import { useMemo, useState } from "react";
import type { Teacher } from "../api/client";
import styles from "./TeacherCard.module.css";

export function TeacherCard({ teacher }: { teacher: Teacher }) {
  const [imgFailed, setImgFailed] = useState(false);

  const safeName = useMemo(() => (teacher.fullName || "\u00A0").trimEnd() || "\u00A0", [teacher.fullName]);
  const safeDept = useMemo(
    () => (teacher.department || "\u00A0").trimEnd() || "\u00A0",
    [teacher.department]
  );

  const showImg = !!teacher.photoUrl && !imgFailed;

  return (
    <article className={styles.card}>
      {showImg ? (
        <img
          className={styles.photo}
          src={teacher.photoUrl}
          alt=""
          loading="eager"
          decoding="async"
          onError={() => setImgFailed(true)}
          draggable={false}
        />
      ) : (
        <div className={styles.photoPlaceholder} />
      )}
      <div className={styles.body}>
        <h2 className={styles.name}>{safeName}</h2>
        <p className={styles.dept}>{safeDept}</p>
      </div>
    </article>
  );
}


