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
  const { current, upcoming, ended, advance, recordSwipe, finishNow, resetSession, ensurePrefetch } =
    useTeacherQueue(2);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLDivElement | null>(null);
  const likeHintRef = useRef<HTMLDivElement | null>(null);
  const dislikeHintRef = useRef<HTMLDivElement | null>(null);
  const hintTextRef = useRef<HTMLDivElement | null>(null);
  const badTextRef = useRef<HTMLSpanElement | null>(null);
  const goodTextRef = useRef<HTMLSpanElement | null>(null);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startT: 0,
    dx: 0,
    dy: 0,
    prevDx: 0,
    prevT: 0,
    lastDx: 0,
    lastT: 0,
    raf: 0
  });

  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [locked, setLocked] = useState(false);
  const [showIntro, setShowIntro] = useState(false);

  const under1 = upcoming[0] ?? null;
  const under2 = upcoming[1] ?? null;
  const finished = ended && current.id === -1;

  const setStageVars = useCallback((like: number, dislike: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.style.setProperty("--like", String(like));
    stage.style.setProperty("--dislike", String(dislike));
  }, []);

  const setHintOpacities = useCallback((like: number, dislike: number) => {
    const l = likeHintRef.current;
    const d = dislikeHintRef.current;
    const t = hintTextRef.current;
    const bad = badTextRef.current;
    const good = goodTextRef.current;

    const likeOn = like > 0.02;
    const dislikeOn = dislike > 0.02;
    const textOn = like > 0.18 || dislike > 0.18;

    setStageVars(like, dislike);

    if (l) {
      l.style.opacity = String(like);
      l.classList.toggle(styles.hintOn, likeOn);
    }
    if (d) {
      d.style.opacity = String(dislike);
      d.classList.toggle(styles.hintOn, dislikeOn);
    }
    if (t) t.classList.toggle(styles.textOn, textOn);
    if (bad) bad.style.opacity = String(dislike);
    if (good) good.style.opacity = String(like);
  }, [setStageVars]);

  const resetActiveStyle = useCallback(
    (animated: boolean) => {
    const el = activeRef.current;
    if (!el) return;
    el.style.transition = animated ? "transform 140ms ease-out, opacity 140ms ease-out" : "none";
    el.style.transform = "translate3d(0px, 0px, 0px) rotate(0deg)";
    el.style.opacity = "1";
    setHintOpacities(0, 0);
  },
    [setHintOpacities]
  );

  const applyDragStyle = useCallback((dx: number, dy: number) => {
    const el = activeRef.current;
    if (!el) return;
    const w = stageRef.current?.clientWidth ?? window.innerWidth;
    const rot = (dx / w) * 18;
    const op = 1 - clamp01(Math.abs(dx) / (w * 0.9)) * 0.6;
    el.style.transform = `translate3d(${dx}px, ${dy * 0.06}px, 0px) rotate(${rot}deg)`;
    el.style.opacity = String(op);

    // Swipe hint intensity (subtle): based on progress relative to threshold.
    const threshold = Math.min(150, Math.max(110, w * 0.32));
    const p = clamp01(Math.abs(dx) / threshold);
    if (dx > 0) setHintOpacities(p, 0);
    else if (dx < 0) setHintOpacities(0, p);
    else setHintOpacities(0, 0);
  }, [setHintOpacities]);

  const commitSwipe = useCallback(
    (teacher: Teacher, value: SwipeValue, dx: number, dy: number) => {
      // Do NOT wait for API. Fire in background.
      void recordSwipe(teacher, value).then((status) => {
        if (status === "IGNORED") finishNow();
      });

      const stageW = stageRef.current?.clientWidth ?? window.innerWidth;
      const flyX = Math.sign(dx || (value === "LIKE" ? 1 : -1)) * (stageW * 1.25);
      const rot = Math.sign(flyX) * 22;

      // IMPORTANT: reset active layer immediately so next card never "inherits" the swipe transform.
      resetActiveStyle(false);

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
    [advance, finishNow, recordSwipe, resetActiveStyle]
  );

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (showIntro || finished) return;
      if (locked) return;
      const el = activeRef.current;
      if (!el) return;
      if (e.button !== 0) return;

      setLocked(true);
      dragRef.current.active = true;
      dragRef.current.pointerId = e.pointerId;
      dragRef.current.startX = e.clientX;
      dragRef.current.startY = e.clientY;
      dragRef.current.startT = e.timeStamp;
      dragRef.current.dx = 0;
      dragRef.current.dy = 0;
      dragRef.current.prevDx = 0;
      dragRef.current.prevT = e.timeStamp;
      dragRef.current.lastDx = 0;
      dragRef.current.lastT = e.timeStamp;

      el.setPointerCapture(e.pointerId);
      el.style.transition = "none";
    },
    [locked]
  );

  const onPointerMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    d.prevDx = d.lastDx;
    d.prevT = d.lastT;

    d.dx = e.clientX - d.startX;
    d.dy = e.clientY - d.startY;
    d.lastDx = d.dx;
    d.lastT = e.timeStamp;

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

      // Ensure we don't keep a pending RAF updating styles after gesture ended.
      if (d.raf) {
        cancelAnimationFrame(d.raf);
        d.raf = 0;
      }

      const dx = d.dx;
      const dy = d.dy;
      const w = stageRef.current?.clientWidth ?? window.innerWidth;
      const threshold = Math.min(150, Math.max(110, w * 0.32));

      // Velocity-based finish: prevents "sticky" feel on fast flicks with short travel.
      const dt = Math.max(1, e.timeStamp - d.prevT);
      const vx = (dx - d.prevDx) / dt; // px/ms (last segment)
      const shouldCommit =
        Math.abs(dx) >= threshold || (Math.abs(vx) >= 0.85 && Math.abs(dx) >= 40);

      if (shouldCommit && current.id !== -1) {
        const value: SwipeValue = dx >= 0 ? "LIKE" : "DISLIKE";
        commitSwipe(current, value, dx, dy);
      } else {
        resetActiveStyle(true);
      }

      // Release pointer capture defensively.
      const el = activeRef.current;
      try {
        if (el && el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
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
    setHintOpacities(0, 0);
  }, [current.id, setHintOpacities]);

  // Intro popup: show once per device.
  useEffect(() => {
    try {
      const seen = window.localStorage.getItem("tsr.seenIntro");
      if (!seen) setShowIntro(true);
    } catch {
      // ignore
    }
  }, []);

  const closeIntro = useCallback(() => {
    try {
      window.localStorage.setItem("tsr.seenIntro", "1");
    } catch {
      // ignore
    }
    setShowIntro(false);
  }, []);

  const startNewSession = useCallback(() => {
    resetSession();
    setTimeout(() => {
      void ensurePrefetch();
    }, 0);
  }, [ensurePrefetch, resetSession]);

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
        <div className={styles.bgWash} />
        {/* Swipe hints live "in the shadow" around the active card, not inside it */}
        <div
          ref={likeHintRef}
          className={styles.swipeHint}
          style={{ opacity: 0 }}
        >
          <div className={`${styles.swipeHintInner} ${styles.likeGlow}`} />
        </div>
        <div
          ref={dislikeHintRef}
          className={styles.swipeHint}
          style={{ opacity: 0 }}
        >
          <div className={`${styles.swipeHintInner} ${styles.dislikeGlow}`} />
        </div>
        <div ref={hintTextRef} className={styles.hintText}>
          <span ref={badTextRef} className={styles.hintBad} style={{ opacity: 0 }}>
            Плохой
          </span>
          <span ref={goodTextRef} className={styles.hintGood} style={{ opacity: 0 }}>
            Хороший
          </span>
        </div>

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

        {showIntro ? (
          <div className={styles.overlay}>
            <div className={styles.modal} role="dialog" aria-modal="true">
              <h3 className={styles.modalTitle}>Честная оценка преподавателей ИГМА</h3>
              <p className={styles.modalText}>
                Этот сервис помогает честно оценить всех преподавателей ИГМА и оставить свой голос.
              </p>
              <button className={styles.cta} onClick={closeIntro} type="button">
                Начать
              </button>
            </div>
          </div>
        ) : null}

        {finished ? (
          <div className={styles.overlay}>
            <div className={styles.modal} role="dialog" aria-modal="true">
              <h3 className={styles.modalTitle}>На сегодня преподаватели закончились</h3>
              <p className={styles.modalText}>Можно открыть новую сессию и продолжить.</p>
              <button className={styles.cta} onClick={startNewSession} type="button">
                Открыть новую сессию
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}


