import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SwipeValue, Teacher } from "../api/client";
import { fetchNextTeacher, postSwipe } from "../api/client";

const PLACEHOLDER_TEACHER: Teacher = {
  id: -1,
  fullName: "",
  department: "",
  photoUrl: ""
};

type State = {
  current: Teacher;
  queue: Teacher[]; // upcoming
};

export function useTeacherQueue(targetUpcoming: number) {
  const [state, setState] = useState<State>({
    current: PLACEHOLDER_TEACHER,
    queue: []
  });

  const stateRef = useRef<State>(state);
  const inflightRef = useRef(0);
  const backoffRef = useRef(400);
  const mountedRef = useRef(true);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const ensurePrefetch = useCallback(async () => {
    // Keep 1 current + targetUpcoming preloaded (2–3 cards total, per requirements).
    while (mountedRef.current && stateRef.current.queue.length + inflightRef.current < targetUpcoming) {
      inflightRef.current += 1;
      try {
        const t = await fetchNextTeacher();
        if (!mountedRef.current) return;

        backoffRef.current = 400;
        setState((prev) => {
          // Fill current if placeholder
          const next =
            prev.current.id === PLACEHOLDER_TEACHER.id
              ? { current: t, queue: prev.queue }
              : { ...prev, queue: [...prev.queue, t] };
          stateRef.current = next;
          return next;
        });
      } catch {
        // backend may be slow/unreliable; retry later without breaking UI
        const wait = Math.min(2500, backoffRef.current);
        backoffRef.current = Math.min(2500, Math.round(backoffRef.current * 1.6));
        await new Promise((r) => setTimeout(r, wait));
      } finally {
        inflightRef.current = Math.max(0, inflightRef.current - 1);
      }
    }
  }, [targetUpcoming]);

  useEffect(() => {
    void ensurePrefetch();
  }, [ensurePrefetch]);

  const advance = useCallback(() => {
    setState((prev) => {
      const next = prev.queue[0];
      if (!next) {
        // never show empty screen: keep current as-is
        return prev;
      }
      return { current: next, queue: prev.queue.slice(1) };
    });
  }, []);

  const recordSwipe = useCallback((teacher: Teacher, value: SwipeValue) => {
    if (teacher.id > 0) postSwipe(teacher.id, value);
  }, []);

  // After advancing, make sure we keep the stack filled.
  useEffect(() => {
    void ensurePrefetch();
  }, [state.current.id, state.queue.length]);

  const upcoming = useMemo(() => state.queue.slice(0, targetUpcoming), [state.queue, targetUpcoming]);

  return {
    current: state.current,
    upcoming,
    advance,
    recordSwipe,
    ensurePrefetch
  };
}


