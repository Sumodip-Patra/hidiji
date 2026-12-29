import { useState, type FormEvent } from 'react';
import { api } from '../api';
import type { Exercise } from '../types';

interface CustomExerciseCardProps {
  onCreated: (exercise: Exercise) => void;
  onCancel: () => void;
}

export function CustomExerciseCard({ onCreated, onCancel }: CustomExerciseCardProps) {
  const [name, setName] = useState('');
  const [bodyPart, setBodyPart] = useState('core');
  const [instruction, setInstruction] = useState('');
  const [equipment, setEquipment] = useState('Bodyweight');
  const [metValue, setMetValue] = useState('4.5');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Exercise name must be at least 2 characters.');
      return;
    }
    if (instruction.trim().length < 4) {
      setError('Add a short instruction (at least 4 characters).');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await api.createExercise({
        name: name.trim(),
        body_part: bodyPart,
        instruction: instruction.trim(),
        equipment: equipment.trim() || 'Bodyweight',
        met_value: Number(metValue) || 4.5,
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create exercise');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        background: '#FFF8EC',
        border: '2px solid #12B5A5',
        borderRadius: 16,
        padding: 12,
        display: 'grid',
        gap: 10,
      }}
    >
      <div className="row-between">
        <strong>Create custom exercise</strong>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {error && <div className="error-box">{error}</div>}
      <div className="field">
        <label htmlFor="ce-name">Exercise name</label>
        <input
          id="ce-name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Bear Crawl"
          required
        />
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="ce-part">Body part</label>
          <select
            id="ce-part"
            className="select"
            value={bodyPart}
            onChange={(e) => setBodyPart(e.target.value)}
          >
            <option value="abs">Abs</option>
            <option value="core">Core</option>
            <option value="biceps">Biceps</option>
            <option value="upper">Upper body</option>
            <option value="legs">Legs</option>
            <option value="cardio">Cardio</option>
            <option value="full_body">Full body</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="ce-intensity">Intensity (MET)</label>
          <select
            id="ce-intensity"
            className="select"
            value={metValue}
            onChange={(e) => setMetValue(e.target.value)}
          >
            <option value="3.0">Light (3.0)</option>
            <option value="4.5">Moderate (4.5)</option>
            <option value="7.0">Vigorous (7.0)</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="ce-equip">Equipment</label>
        <input
          id="ce-equip"
          className="input"
          value={equipment}
          onChange={(e) => setEquipment(e.target.value)}
          placeholder="Bodyweight, Mat, Dumbbells…"
        />
      </div>
      <div className="field">
        <label htmlFor="ce-inst">Short instruction</label>
        <input
          id="ce-inst"
          className="input"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="How to perform it safely"
          required
        />
      </div>
      <button type="submit" className="btn btn-teal btn-block" disabled={saving}>
        {saving ? 'Adding…' : 'Save custom exercise'}
      </button>
    </form>
  );
}
