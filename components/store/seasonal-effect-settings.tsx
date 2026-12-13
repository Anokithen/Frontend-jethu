"use client";

import { useState, type FormEvent } from "react";
import { saveSeasonalEffect } from "@/lib/auth";
import { isSeasonalEffectMode, seasonalEffectOptions, type SeasonalEffectMode } from "@/lib/seasonal-effects";
import { useStore } from "./store-context";
import styles from "./seasonal-effects.module.css";

export function SeasonalEffectSettings() {
  const { seasonalEffect, setSeasonalEffect, settingsLoaded } = useStore();
  const [draft, setDraft] = useState<SeasonalEffectMode | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean } | null>(null);
  const selected = draft ?? seasonalEffect;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settingsLoaded || saving || selected === seasonalEffect) return;
    setSaving(true);
    setFeedback(null);
    try {
      setSeasonalEffect(await saveSeasonalEffect(selected));
      setDraft(null);
      setFeedback({ message: "Seasonal effect published." });
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : "Could not save the seasonal effect.", error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="profile-card seasonal-effect-admin">
      <h2>STOREFRONT SEASONAL EFFECT</h2>
      <form className={styles.settingsForm} onSubmit={save}>
        <label>
          Effect
          <select
            value={selected}
            disabled={!settingsLoaded || saving}
            aria-describedby={selected === "auto" ? "seasonal-calendar" : undefined}
            onChange={event => {
              if (!isSeasonalEffectMode(event.target.value)) return;
              setDraft(event.target.value);
              setFeedback(null);
            }}
          >
            {Object.entries(seasonalEffectOptions).map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
          </select>
        </label>
        <button type="submit" className="button dark" disabled={!settingsLoaded || saving || selected === seasonalEffect}>
          {saving ? "SAVING…" : "PUBLISH EFFECT"}
        </button>
      </form>
      {selected === "auto" && <p id="seasonal-calendar">Uses Sri Lanka time. Spring runs March–May, summer June–August, autumn September–November, and winter December–February.</p>}
      {feedback && <p className="admin-notice" role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
    </section>
  );
}
