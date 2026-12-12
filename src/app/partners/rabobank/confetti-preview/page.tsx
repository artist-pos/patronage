"use client";
// TEMPORARY local preview of the submit confetti — do not commit.
import { useState } from "react";
import { KiwiConfetti } from "../survey/[token]/KiwiConfetti";
import "../survey/[token]/survey.css";

export default function ConfettiPreview() {
  const [run, setRun] = useState(1);
  return (
    <div className="rb">
      <KiwiConfetti key={run} />
      <div className="rb-stage">
        <div className="rb-col">
          <h2 className="rb-title">Thank you</h2>
          <button type="button" className="rb-next" onClick={() => setRun((n) => n + 1)}>Again</button>
        </div>
      </div>
    </div>
  );
}
