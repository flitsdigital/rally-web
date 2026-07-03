import { useCallback, useRef, useState } from "react";

// Undo/redo over één stuk state. ponytail: geen dep, gewoon twee stacks.
export function useHistory<T>(initial: T) {
  const [state, setState] = useState<T>(initial);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const [, tick] = useState(0);
  const bump = () => tick((n) => n + 1);

  // record=false → wijziging niet in de historie (bv. id-swap na opslaan).
  const set = useCallback((next: T | ((p: T) => T), record = true) => {
    setState((prev) => {
      const val = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      if (val === prev) return prev;
      if (record) {
        past.current.push(prev);
        if (past.current.length > 100) past.current.shift();
        future.current = [];
      }
      return val;
    });
  }, []);

  const undo = useCallback(() => {
    if (past.current.length === 0) return;
    setState((prev) => {
      const p = past.current.pop()!;
      future.current.push(prev);
      return p;
    });
    bump();
  }, []);

  const redo = useCallback(() => {
    if (future.current.length === 0) return;
    setState((prev) => {
      const f = future.current.pop()!;
      past.current.push(prev);
      return f;
    });
    bump();
  }, []);

  // Na laden/importeren: nieuwe basis, historie leeg.
  const reset = useCallback((val: T) => {
    past.current = [];
    future.current = [];
    setState(val);
    bump();
  }, []);

  return {
    state,
    set,
    undo,
    redo,
    reset,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  };
}
