"use client";

import { useState } from "react";
import { Award } from "lucide-react";
import { objectives, worlds } from "@/lib/curriculum";
import type { LessonLevel } from "@/lib/learning";
import type { PlacementView } from "@/lib/placement";
import { Dialog, useGame } from "./shared";

export default function ProgressivePlacement({
  study,
}: {
  study: (objective: string, level: LessonLevel) => void;
}) {
  const { cmd, busy } = useGame();
  const [open, setOpen] = useState(false);
  const [topics, setTopics] = useState<string[]>([]);
  const [result, setResult] = useState<PlacementView | null>(null);
  const [choice, setChoice] = useState<number>();
  async function start(selected: string[]) {
    const next = await cmd<PlacementView | null>("startPlacement", selected);
    if (next) {
      setResult(next.result);
      setChoice(undefined);
      setOpen(true);
    }
  }
  async function answer(nextChoice: number) {
    if (!result) return;
    const next = await cmd<PlacementView>("answerPlacement", {
      id: result.id, turn: result.turn, choice: nextChoice,
    });
    if (next) {
      setResult(next.result);
      setChoice(undefined);
    }
  }
  const question = result?.question;
  return <>
    <button className="lessonrow" disabled={busy} onClick={() => void start([])}>
      <Award /><span>Take the placement check</span>
    </button>
    {open && <Dialog title="Choose your starting level" close={() => setOpen(false)}>
      {!result && <>
        <p>Choose up to three topics you know. Each has at most four questions. You can skip this check and explore any lesson.</p>
        <fieldset>
          <legend>Topics to check</legend>
          <label>Choose a topic
            <select value="" onChange={(event) => {
              if (event.target.value) setTopics([...topics, event.target.value]);
            }} disabled={topics.length >= 3}>
              <option value="">Select a topic</option>
              {worlds.map(world => <optgroup label={world.name} key={world.id}>
                {objectives.filter(topic => topic.world === world.id && !topics.includes(topic.id)).map(topic =>
                  <option value={topic.id} key={topic.id}>{topic.title}</option>
                )}
              </optgroup>)}
            </select>
          </label>
          {topics.map(id => <button type="button" className="secondary" key={id}
            onClick={() => setTopics(topics.filter(topic => topic !== id))}>
            Remove {objectives.find(topic => topic.id === id)?.title}
          </button>)}
        </fieldset>
        <button type="button" className="primary" disabled={busy || topics.length === 0}
          onClick={() => void start(topics)}>Begin check</button>
      </>}
      {question && <div key={result.turn}>
        <p>Topic {result.subject} of {result.subjectCount} · {question.title} · {question.level}</p>
        <fieldset>
          <legend>{question.prompt}</legend>
          {question.choices.map((answer, index) => <label className="radio-choice" key={answer}>
            <input type="radio" name="placement-choice" checked={index === choice}
              onChange={() => setChoice(index)} /> {answer}
          </label>)}
        </fieldset>
        <div className="lesson-adapt">
          <button className="primary" type="button" disabled={busy || choice === undefined}
            onClick={() => choice !== undefined && void answer(choice)}>Check and continue</button>
          <button className="secondary" type="button" disabled={busy}
            onClick={() => void answer(-1)}>I’m unsure</button>
        </div>
      </div>}
      {result && !question && <>
        <h3>Suggested starting levels</h3>
        <p>Use these as starting points. This check awards no mastery or XP.</p>
        {result.starts.map(item => {
          const title = objectives.find(topic => topic.id === item.objective)?.title;
          return <div className="callout" key={item.objective}>
            <b>{title} · {item.level}</b>
            <p>{item.checked < 3 ? "Limited evidence" : "Several cases checked"} · {item.checked} answered</p>
            <button type="button" className="secondary" onClick={() => {
              setOpen(false);
              study(item.objective, item.level);
            }}>Open {title}</button>
          </div>;
        })}
      </>}
    </Dialog>}
  </>;
}
