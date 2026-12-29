import { Dumbbell, Pencil, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { CustomExerciseCard } from '../components/CustomExerciseCard';
import type { Exercise, Plan, PlanItem, UserProfile } from '../types';

interface PlansScreenProps {
  user: UserProfile;
  onStartPlan: (plan: Plan) => void;
}

export function PlansScreen({ user, onStartPlan }: PlansScreenProps) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Custom builder state
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [focus, setFocus] = useState('core');
  const [items, setItems] = useState<
    { exercise_id: string; sets: number; reps: number; rest_seconds: number }[]
  >([]);
  const [saving, setSaving] = useState(false);
  const [showNewExercise, setShowNewExercise] = useState(false);

  // AI plan state
  const [showAi, setShowAi] = useState(false);
  const [aiGoal, setAiGoal] = useState(user.goal);
  const [aiExperience, setAiExperience] = useState(user.experience);
  const [aiInjuries, setAiInjuries] = useState(user.injuries);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiBanner, setAiBanner] = useState<{ fallback: boolean; message: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [p, ex] = await Promise.all([api.plans(), api.exercises()]);
      setPlans(p);
      setExercises(ex);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load plans');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const readyMade = plans.filter((p) => p.kind === 'ready_made');
  const mine = plans.filter((p) => p.kind !== 'ready_made');

  const openNewBuilder = () => {
    setEditingPlanId(null);
    setTitle('');
    setDescription('');
    setFocus('core');
    setItems(
      exercises.length
        ? [{ exercise_id: exercises[0].id, sets: 3, reps: 12, rest_seconds: 45 }]
        : []
    );
    setShowBuilder(true);
    setShowAi(false);
  };

  const openEditBuilder = (plan: Plan) => {
    setEditingPlanId(plan.id);
    setTitle(plan.title);
    setDescription(plan.description);
    setFocus(plan.focus);
    setItems(
      plan.items.map((it: PlanItem) => ({
        exercise_id: it.exercise_id,
        sets: it.sets,
        reps: it.reps,
        rest_seconds: it.rest_seconds,
      }))
    );
    setShowBuilder(true);
    setShowAi(false);
  };

  const handleSaveCustom = async () => {
    if (!title.trim() || items.length === 0) {
      setError('Add a plan name and at least one exercise.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editingPlanId) {
        await api.updatePlan(editingPlanId, { title, description, focus, items });
      } else {
        await api.createPlan({ title, description, focus, items });
      }
      setShowBuilder(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save plan');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (planId: number) => {
    try {
      await api.deletePlan(planId);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete plan');
    }
  };

  const handleGenerateAi = async () => {
    setAiLoading(true);
    setAiBanner(null);
    setError('');
    try {
      const res = await api.generateAiPlan({
        weight_kg: user.weight_kg,
        height_cm: user.height_cm,
        age: user.age,
        goal: aiGoal,
        experience: aiExperience,
        injuries: aiInjuries,
      });
      setAiBanner({ fallback: res.fallback, message: res.message });
      await loadData();
      if (!res.fallback) {
        setShowAi(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI plan failed');
    } finally {
      setAiLoading(false);
    }
  };

  const cardTheme = (focusName: string) => {
    if (focusName === 'abs') return 'card-coral';
    if (focusName === 'core') return 'card-teal';
    return 'card-yellow';
  };

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Workout Plans</h1>
          <p className="page-subtitle">Ready-made, custom, or AI-built by Hidi</p>
        </div>
      </header>

      <div className="screen-content">
        <div className="grid-2">
          <button type="button" className="btn btn-outline" onClick={openNewBuilder}>
            <Plus size={18} /> Build my own
          </button>
          <button
            type="button"
            className="btn btn-yellow"
            onClick={() => {
              setShowAi((v) => !v);
              setShowBuilder(false);
            }}
          >
            <Sparkles size={18} /> Ask Hidi (AI)
          </button>
        </div>

        {aiBanner && (
          <div
            className="disclaimer-box"
            style={{
              background: aiBanner.fallback ? '#FFF3D6' : '#D7F5F2',
              borderColor: aiBanner.fallback ? '#F0D281' : '#12B5A5',
              color: aiBanner.fallback ? '#5C4612' : '#0B5A53',
            }}
          >
            {aiBanner.message}
          </div>
        )}

        {error && <div className="error-box" role="alert">{error}</div>}

        {showAi && (
          <div className="card" style={{ display: 'grid', gap: 12 }}>
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Ask Hidi (Sarvam AI)</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setShowAi(false)}>
                Close
              </button>
            </div>
            <div className="field">
              <label htmlFor="ai-goal">What do you want to focus on?</label>
              <select
                id="ai-goal"
                className="select"
                value={aiGoal}
                onChange={(e) => setAiGoal(e.target.value)}
              >
                <option value="abs">Abs &amp; midsection</option>
                <option value="core">Core stability</option>
                <option value="biceps">Biceps &amp; arms</option>
                <option value="general_fitness">Balanced full body</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ai-exp">Experience</label>
              <select
                id="ai-exp"
                className="select"
                value={aiExperience}
                onChange={(e) =>
                  setAiExperience(e.target.value as 'beginner' | 'intermediate' | 'advanced')
                }
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ai-inj">Injuries or sensitive areas</label>
              <input
                id="ai-inj"
                className="input"
                value={aiInjuries}
                onChange={(e) => setAiInjuries(e.target.value)}
                placeholder="e.g. mild wrist soreness"
              />
            </div>
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={aiLoading}
              onClick={handleGenerateAi}
            >
              {aiLoading ? 'Hidi is thinking…' : 'Create AI Plan'}
            </button>
            <div className="disclaimer-box">
              General guidance, not medical advice. Stop if you feel pain or dizziness.
            </div>
          </div>
        )}

        {showBuilder && (
          <div className="card" style={{ display: 'grid', gap: 12 }}>
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                {editingPlanId ? 'Edit custom plan' : 'Build my own plan'}
              </h2>
              <button type="button" className="btn btn-ghost" onClick={() => setShowBuilder(false)}>
                Cancel
              </button>
            </div>
            <div className="field">
              <label htmlFor="custom-title">Plan name</label>
              <input
                id="custom-title"
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Morning Energy Flow"
              />
            </div>
            <div className="field">
              <label htmlFor="custom-desc">Short note</label>
              <input
                id="custom-desc"
                className="input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Quick 15-minute routine"
              />
            </div>
            <div className="field">
              <label htmlFor="custom-focus">Focus</label>
              <select
                id="custom-focus"
                className="select"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
              >
                <option value="abs">Abs</option>
                <option value="core">Core</option>
                <option value="biceps">Biceps</option>
                <option value="full_body">Full body</option>
              </select>
            </div>

            {items.map((it, idx) => (
              <div
                key={idx}
                style={{
                  background: '#FFF8EC',
                  border: '1.5px solid #EDE2CF',
                  borderRadius: 14,
                  padding: 10,
                  display: 'grid',
                  gap: 8,
                }}
              >
                <div className="row-between">
                  <select
                    className="select"
                    value={it.exercise_id}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, exercise_id: e.target.value } : row
                        )
                      )
                    }
                  >
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.body_part})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ minWidth: 48, padding: 8 }}
                    aria-label="Remove exercise"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
                <div className="grid-3">
                  <div className="field">
                    <label>Sets</label>
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={6}
                      value={it.sets}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, sets: Number(e.target.value) || 1 } : row
                          )
                        )
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Reps</label>
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={30}
                      value={it.reps}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, reps: Number(e.target.value) || 1 } : row
                          )
                        )
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Rest (s)</label>
                    <input
                      className="input"
                      type="number"
                      min={15}
                      max={180}
                      value={it.rest_seconds}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, rest_seconds: Number(e.target.value) || 30 }
                              : row
                          )
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            ))}

            <div className="grid-2">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() =>
                  exercises.length &&
                  setItems((prev) => [
                    ...prev,
                    { exercise_id: exercises[0].id, sets: 3, reps: 10, rest_seconds: 45 },
                  ])
                }
              >
                <Plus size={18} /> Add exercise
              </button>
              <button
                type="button"
                className="btn btn-teal"
                onClick={() => setShowNewExercise((v) => !v)}
              >
                <Plus size={18} /> Custom exercise
              </button>
            </div>

            {showNewExercise && (
              <CustomExerciseCard
                onCancel={() => setShowNewExercise(false)}
                onCreated={(ex) => {
                  setExercises((prev) => [ex, ...prev]);
                  setItems((prev) => [
                    ...prev,
                    { exercise_id: ex.id, sets: 3, reps: 12, rest_seconds: 45 },
                  ]);
                  setShowNewExercise(false);
                }}
              />
            )}

            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={saving}
              onClick={handleSaveCustom}
            >
              {saving ? 'Saving…' : 'Save plan'}
            </button>
          </div>
        )}

        {loading && <div className="card loading-box">Loading plans…</div>}

        {!loading && readyMade.length > 0 && (
          <div style={{ display: 'grid', gap: 12 }}>
            {readyMade.map((plan) => (
              <div key={plan.id} className={`card ${cardTheme(plan.focus)}`} style={{ padding: 18 }}>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.9 }}>
                    {plan.focus}
                  </span>
                  <Dumbbell size={20} />
                </div>
                <h2 style={{ margin: '0 0 6px', fontSize: '1.4rem', fontWeight: 900 }}>
                  {plan.title}
                </h2>
                <p style={{ margin: '0 0 12px', fontWeight: 600, opacity: 0.95 }}>
                  {plan.description}
                </p>
                <div className="row-between">
                  <span style={{ fontSize: '0.85rem', fontWeight: 800 }}>
                    {plan.items.length} exercises ·{' '}
                    {plan.items.reduce((s, it) => s + it.sets, 0)} sets
                  </span>
                  <button
                    type="button"
                    className="btn"
                    style={{ background: '#fff', color: '#2B2440', minHeight: 48 }}
                    onClick={() => onStartPlan(plan)}
                  >
                    <Play size={18} /> Start
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && mine.length > 0 && (
          <div style={{ display: 'grid', gap: 10 }}>
            <h2 style={{ margin: '6px 0 0', fontSize: '1.05rem' }}>My custom &amp; AI plans</h2>
            {mine.map((plan) => (
              <div key={plan.id} className="card">
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <strong>{plan.title}</strong>
                  <span className={`badge ${plan.kind === 'ai' ? 'badge-coral' : 'badge-teal'}`}>
                    {plan.kind === 'ai' ? 'AI' : 'Custom'}
                  </span>
                </div>
                <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.88rem', fontWeight: 600 }}>
                  {plan.items.length} exercises · {plan.items.reduce((s, it) => s + it.sets, 0)} sets
                </p>
                <div className="row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    onClick={() => onStartPlan(plan)}
                  >
                    <Play size={18} /> Start
                  </button>
                  {plan.kind === 'custom' && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ minWidth: 48, padding: 10 }}
                      aria-label={`Edit ${plan.title}`}
                      onClick={() => openEditBuilder(plan)}
                    >
                      <Pencil size={18} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ minWidth: 48, padding: 10 }}
                    aria-label={`Delete ${plan.title}`}
                    onClick={() => handleDelete(plan.id)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="disclaimer-box">
          General guidance, not medical advice. Stop if you feel pain or dizziness.
        </div>
      </div>
    </>
  );
}
