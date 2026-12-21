
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import {
  generateGoals,
  type GoalSuggestion,
} from '../lib/ai';

import {
  getAdaptiveProgress,
  generateAdaptiveGoals,
  type AvailableMinutes,
} from '../lib/adaptive';

import type { WeeklyStats } from '../lib/insights';

interface Props {
  friendshipId: string;
  disabled?: boolean;
  onSave: (goals: GoalSuggestion[]) => Promise<void> | void;
}

type PlannerMode = 'create' | 'adapt';

interface EditableGoal extends GoalSuggestion {
  selected: boolean;
}

export default function AIGoalPlanner({
  friendshipId,
  disabled = false,
  onSave,
}: Props) {
  const [expanded, setExpanded] = useState(false);

  const [mode, setMode] =
    useState<PlannerMode>('create');

  const [focus, setFocus] = useState('');

  const [minutes, setMinutes] =
    useState<AvailableMinutes>(30);

  const [progress, setProgress] =
    useState<WeeklyStats | null>(null);

  const [suggestions, setSuggestions] =
    useState<EditableGoal[]>([]);

  const [loading, setLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const busy =
    disabled || loading || loadingProgress || saving;

  async function changeMode(nextMode: PlannerMode) {
    if (busy) return;

    setMode(nextMode);
    setSuggestions([]);
    setError('');

    if (nextMode === 'adapt') {
      setFocus((value) => value.slice(0, 180));

      try {
        setLoadingProgress(true);
        setProgress(null);

        const stats = await getAdaptiveProgress(friendshipId);
        setProgress(stats);
      } catch {
        setError('Could not load your recent progress.');
      } finally {
        setLoadingProgress(false);
      }
    }
  }

  async function handleGenerate() {
    if (busy) return;

    if (focus.trim().length < 5) {
      setError('Please describe what you want to achieve.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setSuggestions([]);

      let goals: GoalSuggestion[];

      if (mode === 'adapt') {
        goals = await generateAdaptiveGoals(
          friendshipId,
          focus,
          minutes
        );
      } else {
        goals = await generateGoals(focus);
      }

      setSuggestions(
        goals.map((goal) => ({
          ...goal,
          selected: true,
        }))
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate goals.'
      );
    } finally {
      setLoading(false);
    }
  }

  function updateSuggestion(
    index: number,
    changes: Partial<EditableGoal>
  ) {
    setSuggestions((previous) =>
      previous.map((goal, i) =>
        i === index
          ? { ...goal, ...changes }
          : goal
      )
    );
  }

  async function handleSave() {
    if (busy) return;

    const selected = suggestions
      .filter((goal) => goal.selected)
      .map(({ title, description }) => ({
        title: title.trim(),
        description: description.trim(),
      }));

    if (selected.length === 0) {
      setError('Select at least one goal.');
      return;
    }

    if (selected.some((goal) => !goal.title)) {
      setError('Every selected goal needs a title.');
      return;
    }

    try {
      setSaving(true);
      setError('');

      await onSave(selected);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save your goals.'
      );
    } finally {
      setSaving(false);
    }
  }

  const selectedCount = suggestions.filter(
    (goal) => goal.selected
  ).length;

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => setExpanded(!expanded)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
      >
        <Ionicons
          name="sparkles"
          size={23}
          color="#824A20"
        />

        <View style={styles.headerText}>
          <Text style={styles.title}>
            AI Goal Planner
          </Text>

          <Text style={styles.subtitle}>
            Create a plan or adapt your existing routine
          </Text>
        </View>

        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={22}
          color="#824A20"
        />
      </TouchableOpacity>

      {expanded && (
        <View style={styles.content}>

          {/* PLANNER MODE */}
          <View style={styles.row}>
            {(['create', 'adapt'] as PlannerMode[]).map(
              (item) => (
                <TouchableOpacity
                  key={item}
                  disabled={busy}
                  onPress={() => changeMode(item)}
                  style={[
                    styles.option,
                    mode === item && styles.activeOption,
                  ]}
                >
                  <Text
                    style={[
                      styles.optionText,
                      mode === item && styles.activeText,
                    ]}
                  >
                    {item === 'create'
                      ? 'Create a Plan'
                      : 'Adapt My Plan'}
                  </Text>
                </TouchableOpacity>
              )
            )}
          </View>

          {/* ADAPTIVE CONTEXT */}
          {mode === 'adapt' && (
            <>
              {loadingProgress && (
                <ActivityIndicator color="#824A20" />
              )}

              {progress && (
                <View style={styles.progressBox}>
                  <Text style={styles.label}>
                    Recent shared progress
                  </Text>

                  <Text style={styles.progressValue}>
                    {progress.new_goals_completed} of{' '}
                    {progress.goals_created} new goals completed
                  </Text>

                  <Text style={styles.subtitle}>
                    {progress.completion_rate === null
                      ? 'No new goals this week'
                      : `${progress.completion_rate}% completion rate`}
                    {' · '}
                    {progress.active_days}/7 active days
                  </Text>
                </View>
              )}
            </>
          )}

          <Text style={styles.label}>
            What do you want to focus on?
          </Text>

          <TextInput
            style={styles.input}
            value={focus}
            editable={!busy}
            multiline
            maxLength={mode === 'adapt' ? 180 : 500}
            placeholder="e.g. Prepare for a data structures exam"
            placeholderTextColor="#AA9483"
            onChangeText={(value) => {
              setFocus(value);
              setSuggestions([]);
            }}
          />

          {/* TIME BUDGET */}
          {mode === 'adapt' && (
            <>
              <Text style={styles.label}>
                Available time per day
              </Text>

              <View style={styles.row}>
                {([15, 30, 60] as AvailableMinutes[]).map(
                  (value) => (
                    <TouchableOpacity
                      key={value}
                      disabled={busy}
                      style={[
                        styles.option,
                        minutes === value &&
                          styles.activeOption,
                      ]}
                      onPress={() => {
                        setMinutes(value);
                        setSuggestions([]);
                      }}
                    >
                      <Text
                        style={[
                          styles.optionText,
                          minutes === value &&
                            styles.activeText,
                        ]}
                      >
                        {value} min
                      </Text>
                    </TouchableOpacity>
                  )
                )}
              </View>
            </>
          )}

          <Text style={styles.note}>
            Use a general focus. Do not include personal
            or confidential information.
          </Text>

          <TouchableOpacity
            disabled={busy}
            style={[
              styles.button,
              busy && styles.disabled,
            ]}
            onPress={handleGenerate}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                {mode === 'adapt'
                  ? 'Generate Adapted Plan'
                  : 'Generate Goals'}
              </Text>
            )}
          </TouchableOpacity>

          {!!error && (
            <Text style={styles.error}>{error}</Text>
          )}

          {/* EDITABLE SUGGESTIONS */}
          {suggestions.length > 0 && (
            <>
              <Text style={styles.label}>
                Review your suggested goals
              </Text>

              {suggestions.map((goal, index) => (
                <View
                  key={index}
                  style={[
                    styles.suggestion,
                    !goal.selected && styles.unselected,
                  ]}
                >
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() =>
                      updateSuggestion(index, {
                        selected: !goal.selected,
                      })
                    }
                    style={styles.selectionRow}
                    accessibilityRole="checkbox"
                    accessibilityState={{
                      checked: goal.selected,
                    }}
                  >
                    <Ionicons
                      name={
                        goal.selected
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={22}
                      color="#739CB5"
                    />

                    <Text style={styles.label}>
                      Include goal {index + 1}
                    </Text>
                  </TouchableOpacity>

                  <TextInput
                    style={styles.goalTitle}
                    value={goal.title}
                    maxLength={100}
                    editable={!busy}
                    onChangeText={(title) =>
                      updateSuggestion(index, { title })
                    }
                  />

                  <TextInput
                    style={styles.goalDescription}
                    value={goal.description}
                    maxLength={250}
                    multiline
                    editable={!busy}
                    onChangeText={(description) =>
                      updateSuggestion(index, {
                        description,
                      })
                    }
                  />
                </View>
              ))}

              {mode === 'adapt' && (
                <Text style={styles.note}>
                  Your existing goals will remain unchanged.
                  Review the new suggestions before adding them.
                </Text>
              )}

              <TouchableOpacity
                onPress={handleSave}
                disabled={busy || selectedCount === 0}
                style={[
                  styles.button,
                  (busy || selectedCount === 0) &&
                    styles.disabled,
                ]}
              >
                <Text style={styles.buttonText}>
                  {saving
                    ? 'Saving...'
                    : `Save ${selectedCount} Goal${selectedCount !== 1 ? 's' : ''}`}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FCF9EF',
    borderWidth: 2.5,
    borderColor: '#C7967D',
    borderRadius: 22,
    marginTop: 18,
    padding: 14,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  headerText: {
    flex: 1,
  },

  title: {
    fontFamily: 'Itim',
    fontSize: 21,
    color: '#824A20',
  },

  subtitle: {
    fontFamily: 'Itim',
    fontSize: 12,
    color: '#92715A',
  },

  content: {
    marginTop: 14,
    gap: 10,
  },

  row: {
    flexDirection: 'row',
    gap: 8,
  },

  option: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#C7967D',
    borderRadius: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },

  activeOption: {
    backgroundColor: '#739CB5',
    borderColor: '#739CB5',
  },

  optionText: {
    fontFamily: 'Itim',
    fontSize: 14,
    color: '#824A20',
  },

  activeText: {
    color: '#FFFFFF',
  },

  progressBox: {
    backgroundColor: '#E4EEDB',
    borderRadius: 16,
    padding: 12,
    gap: 5,
  },

  progressValue: {
    fontFamily: 'Itim',
    fontSize: 21,
    color: '#456647',
  },

  label: {
    fontFamily: 'Itim',
    fontSize: 15,
    fontWeight: '600',
    color: '#824A20',
  },

  input: {
    fontFamily: 'Itim',
    fontSize: 15,
    color: '#824A20',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#C7967D',
    borderRadius: 16,
    padding: 12,
    minHeight: 72,
    textAlignVertical: 'top',
  },

  button: {
    backgroundColor: '#739CB5',
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
  },

  buttonText: {
    fontFamily: 'Itim',
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },

  disabled: {
    opacity: 0.5,
  },

  note: {
    fontFamily: 'Itim',
    fontSize: 12,
    color: '#92715A',
  },

  error: {
    fontFamily: 'Itim',
    fontSize: 14,
    color: '#B94A48',
  },

  suggestion: {
    padding: 10,
    borderWidth: 1.5,
    borderColor: '#C7967D',
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    gap: 8,
  },

  unselected: {
    opacity: 0.5,
  },

  selectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  goalTitle: {
    fontFamily: 'Itim',
    color: '#824A20',
    fontSize: 17,
    fontWeight: '600',
    padding: 6,
  },

  goalDescription: {
    fontFamily: 'Itim',
    color: '#824A20',
    fontSize: 14,
    padding: 6,
  },
});
