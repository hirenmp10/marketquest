"use client";
import { useEffect, useState } from "react";
import { Compass, Flag, MoveRight } from "lucide-react";
import {
  adventures,
  adventureTransition,
  recommendedAdventure,
  compoundVisual,
} from "@/lib/adventures";
import { objectives } from "@/lib/curriculum";
import { Dialog, useGame } from "./shared";

const rupees = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value);

export default function LearningAdventures() {
  const { s } = useGame();
  const next = objectives.find((item) => item.id === s.next)!;
  const due = [...s.mastery]
    .filter((item) => item.review <= s.today)
    .sort((a, b) => a.score - b.score || a.review.localeCompare(b.review))[0];
  const dueWorld =
    due && objectives.find((item) => item.id === due.objective)?.world;
  const suggested = recommendedAdventure(next.world, dueWorld);
  const [selected, setSelected] = useState(suggested.id);
  const [route, setRoute] = useState<typeof adventures>([]);
  const [expert, setExpert] = useState(false);
  const [caseIndex, setCaseIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [total, setTotal] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [decisions, setDecisions] = useState(0);
  const [done, setDone] = useState(false);
  const current = route[caseIndex];
  useEffect(() => {
    const id = sessionStorage.getItem("mq-open-adventure");
    if (!id) return;
    sessionStorage.removeItem("mq-open-adventure");
    if (adventures.some((adventure) => adventure.id === id))
      queueMicrotask(() => {
        setSelected(id);
        document.querySelector('[data-tour-anchor="adventure"]')?.scrollIntoView({ block: "center" });
      });
  }, []);
  function begin(options: typeof adventures, harder: boolean) {
    setRoute(options);
    setExpert(harder);
    setCaseIndex(0);
    setStepIndex(0);
    setTotal(options[0].initial);
    setFeedback("");
    setDecisions(0);
    setDone(false);
  }
  function advance() {
    if (!stepIndex) setStepIndex(1);
    else if (caseIndex + 1 < route.length) {
      setCaseIndex(caseIndex + 1);
      setStepIndex(0);
      setTotal(route[caseIndex + 1].initial);
    } else setDone(true);
    setFeedback("");
  }
  const step = current?.decisions[stepIndex](total, expert);
  return (
    <section className="panel feature">
      <div className="cardhead">
        <Compass size={20} />
        <h2>Financial adventures</h2>
      </div>
      <p>
        Try a case that connects two skills. Your choices use fictional money
        and leave your wallet and XP untouched.
      </p>
      <label className="form">
        Choose an adventure
        <select
          data-tour-anchor="adventure"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          {adventures.map((adventure) => (
            <option key={adventure.id} value={adventure.id}>
              {adventure.title}
            </option>
          ))}
        </select>
      </label>
      <div className="lesson-adapt">
        <button
          className="primary"
          onClick={() =>
            begin(
              [adventures.find((item) => item.id === selected)!],
              (s.mastery.find((item) => item.objective === s.next)?.score ??
                0) >= 3,
            )
          }
        >
          Start adventure <MoveRight size={16} />
        </button>
        <button
          className="secondary"
          onClick={() =>
            begin(
              [
                suggested,
                ...adventures.filter((item) => item !== suggested).slice(0, 2),
              ],
              true,
            )
          }
        >
          <Flag size={16} /> Try a multi-topic boss review
        </button>
      </div>
      <InterestGraph />
      {current && (
        <Dialog
          title={route.length > 1 ? "Multi-topic boss review" : current.title}
          close={() => setRoute([])}
        >
          {done ? (
            <>
              <h3>Adventure finished</h3>
              <p>
                {decisions} of {route.length * 2} decisions fit the given
                constraints. Open any topic in the Academy for more practice.
              </p>
              <button className="primary" onClick={() => setRoute([])}>
                Back to quests
              </button>
            </>
          ) : (
            <>
              <div className="adventure-meter">
                <span>
                  Decision {caseIndex * 2 + stepIndex + 1} of {route.length * 2}
                </span>
                <progress
                  max={route.length * 2}
                  value={caseIndex * 2 + stepIndex + Number(!!feedback)}
                  aria-label="Adventure decisions completed"
                />
              </div>
              <h3>{current.title}</h3>
              <p>{current.context}</p>
              <p>
                <strong>{current.metric}</strong> {rupees(total)}
              </p>
              {feedback ? (
                <div role="status" className="callout">
                  <p>{feedback}</p>
                  <button className="primary" onClick={advance}>
                    Continue
                  </button>
                </div>
              ) : (
                <fieldset className="adventure-choices">
                  <legend>{step?.prompt}</legend>
                  {step?.choices
                    .map(
                      (choice, index, choices) =>
                        choices[
                          (index + caseIndex + stepIndex) % choices.length
                        ],
                    )
                    .map((choice) => (
                      <button
                        type="button"
                        className="secondary"
                        key={choice.label}
                        onClick={() => {
                          setTotal(adventureTransition(total, choice));
                          setFeedback(choice.explanation);
                          if (choice.sound) setDecisions(decisions + 1);
                        }}
                      >
                        {choice.label}
                      </button>
                    ))}
                </fieldset>
              )}
            </>
          )}
        </Dialog>
      )}
    </section>
  );
}
function InterestGraph() {
  const [years, setYears] = useState(3);
  const [rate, setRate] = useState(8);
  const values = compoundVisual(10000, rate, years);
  const max = values.at(-1)!.compound;
  return (
    <details className="interest-lab">
      <summary>Compare simple and compound interest</summary>
      <p>
        Start with ₹10,000. The bar lengths compare ending balances. This
        illustration uses the same annual rate, no deposits, fees or taxes.
      </p>
      <div className="adventure-inputs">
        <label>
          Years · {years}
          <input
            type="range"
            min="1"
            max="10"
            value={years}
            onChange={(event) => setYears(Number(event.target.value))}
          />
        </label>
        <label>
          Annual rate · {rate}%
          <input
            type="range"
            min="1"
            max="20"
            value={rate}
            onChange={(event) => setRate(Number(event.target.value))}
          />
        </label>
      </div>
      <div className="tablewrap">
        <table>
          <caption>Illustrated ending balances in rupees</caption>
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Simple</th>
              <th scope="col">Compounded annually</th>
            </tr>
          </thead>
          <tbody>
            {values.map((row) => (
              <tr key={row.year}>
                <th scope="row">{row.year}</th>
                <td>
                  {rupees(row.simple)}
                  <progress aria-hidden="true" max={max} value={row.simple} />
                </td>
                <td>
                  {rupees(row.compound)}
                  <progress aria-hidden="true" max={max} value={row.compound} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
