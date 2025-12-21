import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import type { SwipeValue, Teacher } from "../api/client";
import { TeacherCard } from "./TeacherCard";
import styles from "./Deck.module.css";
import { useTeacherQueue } from "../hooks/useTeacherQueue";

type Leaving = {
  teacher: Teacher;
  style: CSSProperties;
};

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

export function Deck() {
  // 1 current + up to 2 undercards => 2–3 cards visible/ready
  const { current, upcoming, advance, recordSwipe } = useTeacherQueue(2);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLDivElement | null>(null);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    dx: 0,
    dy: 0,
    raf: 0
  });

  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [locked, setLocked] = useState(false);

  const under1 = upcoming[0] ?? null;
  const under2 = upcoming[1] ?? null;

  const resetActiveStyle = useCallback(() => {
    const el = activeRef.current;
    if (!el) return;
    el.style.transition = "transform 140ms ease-out, opacity 140ms ease-out";
    el.style.transform = "translate3d(0px, 0px, 0px) rotate(0deg)";
    el.style.opacity = "1";
  }, []);

  const applyDragStyle = useCallback((dx: number, dy: number) => {
    const el = activeRef.current;
    if (!el) return;
    const w = stageRef.current?.clientWidth ?? window.innerWidth;
    const rot = (dx / w) * 18;
    const op = 1 - clamp01(Math.abs(dx) / (w * 0.9)) * 0.6;
    el.style.transform = `translate3d(${dx}px, ${dy * 0.06}px, 0px) rotate(${rot}deg)`;
    el.style.opacity = String(op);
  }, []);

  const commitSwipe = useCallback(
    (teacher: Teacher, value: SwipeValue, dx: number, dy: number) => {
      // Do NOT wait for API. Fire in background.
      recordSwipe(teacher, value);

      const stageW = stageRef.current?.clientWidth ?? window.innerWidth;
      const flyX = Math.sign(dx || (value === "LIKE" ? 1 : -1)) * (stageW * 1.25);
      const rot = Math.sign(flyX) * 22;

      setLeaving({
        teacher,
        style: {
          transform: `translate3d(${dx}px, ${dy * 0.06}px, 0px) rotate(${(dx / stageW) * 18}deg)`,
          opacity: 1
        }
      });

      // Immediately show next card underneath
      advance();

      // Animate leaving card out
      requestAnimationFrame(() => {
        setLeaving((prev) =>
          prev
            ? {
                ...prev,
                style: {
                  transition: "transform 180ms ease-out, opacity 180ms ease-out",
                  transform: `translate3d(${flyX}px, ${dy * 0.04}px, 0px) rotate(${rot}deg)`,
                  opacity: 0
                }
              }
            : prev
        );
      });

      // Cleanup
      window.setTimeout(() => setLeaving(null), 220);
    },
    [advance, recordSwipe]
  );

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (locked) return;
      const el = activeRef.current;
      if (!el) return;
      if (e.button !== 0) return;

      setLocked(true);
      dragRef.current.active = true;
      dragRef.current.pointerId = e.pointerId;
      dragRef.current.startX = e.clientX;
      dragRef.current.startY = e.clientY;
      dragRef.current.dx = 0;
      dragRef.current.dy = 0;

      el.setPointerCapture(e.pointerId);
      el.style.transition = "none";
    },
    [locked]
  );

  const onPointerMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    d.dx = e.clientX - d.startX;
    d.dy = e.clientY - d.startY;

    if (d.raf) return;
    d.raf = requestAnimationFrame(() => {
      d.raf = 0;
      applyDragStyle(d.dx, d.dy);
    });
  }, [applyDragStyle]);

  const endGesture = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;

      d.active = false;
      setLocked(false);

      const dx = d.dx;
      const dy = d.dy;
      const w = stageRef.current?.clientWidth ?? window.innerWidth;
      const threshold = Math.min(150, Math.max(110, w * 0.32));

      if (Math.abs(dx) >= threshold && current.id !== -1) {
        const value: SwipeValue = dx > 0 ? "LIKE" : "DISLIKE";
        commitSwipe(current, value, dx, dy);
      } else {
        resetActiveStyle();
      }
    },
    [commitSwipe, current, resetActiveStyle]
  );

  // If teacher changed (after advance), make sure active transform is reset.
  useEffect(() => {
    const el = activeRef.current;
    if (!el) return;
    el.style.transition = "none";
    el.style.transform = "translate3d(0px, 0px, 0px) rotate(0deg)";
    el.style.opacity = "1";
  }, [current.id]);

  const activeCardHandlers = useMemo(
    () => ({
      onPointerDown,
      onPointerMove,
      onPointerUp: endGesture,
      onPointerCancel: endGesture
    }),
    [endGesture, onPointerDown, onPointerMove]
  );

  return (
    <div className={styles.root}>
      <div className={styles.stage} ref={stageRef}>
        {under2 ? (
          <div className={`${styles.layer} ${styles.under2}`}>
            <TeacherCard teacher={under2} />
          </div>
        ) : null}

        {under1 ? (
          <div className={`${styles.layer} ${styles.under}`}>
            <TeacherCard teacher={under1} />
          </div>
        ) : null}

        <div className={`${styles.layer} ${styles.active}`} ref={activeRef} {...activeCardHandlers}>
          <TeacherCard teacher={current} />
        </div>

        {leaving ? (
          <div className={`${styles.layer} ${styles.leaving}`} style={leaving.style}>
            <TeacherCard teacher={leaving.teacher} />
          </div>
        ) : null}
      </div>
    </div>
  );
}


