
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
import { generateGoals } from '../lib/ai';
import type { GoalSuggestion } from '../lib/ai';

type Props = {
  disabled: boolean;
  onSave: (goals: GoalSuggestion[]) => Promise<void>;
};

type SelectableGoal = GoalSuggestion & {
  selected: boolean;
};

export default function AIGoalPlanner({
  disabled,
  onSave,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [goals, setGoals] = useState<SelectableGoal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const busy = loading || disabled;
  const selectedGoals = goals.filter(goal => goal.selected);

  async function handleGenerate() {
    if (busy) return;

    setError('');
    setLoading(true);
    setGoals([]);

    try {
      const suggestions = await generateGoals(prompt);

      setGoals(
        suggestions.map(goal => ({
          ...goal,
          selected: true,
        }))
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong.'
      );
    } finally {
      setLoading(false);
    }
  }

  function updateGoal(
    index: number,
    updates: Partial<SelectableGoal>
  ) {
    setGoals(previous =>
      previous.map((goal, i) =>
        i === index ? { ...goal, ...updates } : goal
      )
    );
  }

  async function handleSave() {
    if (busy || selectedGoals.length === 0) return;

    setError('');

    if (selectedGoals.some(goal => !goal.title.trim())) {
      setError('Please give every selected goal a title.');
      return;
    }

    try {
      await onSave(
        selectedGoals.map(({ title, description }) => ({
          title: title.trim(),
          description: description.trim(),
        }))
      );

      setGoals([]);
      setPrompt('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save goals.'
      );
    }
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => setExpanded(!expanded)}
        disabled={busy}
      >
        <Ionicons name="sparkles" size={23} color="#824A20" />

        <Text style={styles.heading}>Plan with AI</Text>

        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color="#824A20"
        />
      </TouchableOpacity>

      {expanded && (
        <View>
          <Text style={styles.subtitle}>
            Big goals start with little steps!
          </Text>

          <TextInput
            style={styles.input}
            placeholder="What do you want to achieve?"
            placeholderTextColor="#B0A093"
            value={prompt}
            onChangeText={setPrompt}
            multiline
            maxLength={500}
            editable={!busy}
          />

          <Text style={styles.hint}>
            {prompt.length}/500 characters
          </Text>

          <Text style={styles.hint}>
            Powered by Gemini. Do not enter private or
            sensitive information.
          </Text>

          <TouchableOpacity
            style={[
              styles.generateButton,
              (busy || prompt.trim().length < 5) &&
                styles.disabled,
            ]}
            onPress={handleGenerate}
            disabled={busy || prompt.trim().length < 5}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                ✨ Generate Goals
              </Text>
            )}
          </TouchableOpacity>

          {!!error && (
            <Text style={styles.error}>{error}</Text>
          )}

          {goals.length > 0 && (
            <View style={styles.results}>
              <Text style={styles.heading}>
                Your suggested goals
              </Text>

              <Text style={styles.subtitle}>
                Edit, select or remove any suggestion.
              </Text>

              {goals.map((goal, index) => (
                <View
                  key={index}
                  style={[
                    styles.goalCard,
                    !goal.selected && styles.unselected,
                  ]}
                >
                  <TouchableOpacity
                    style={styles.selectionRow}
                    onPress={() =>
                      updateGoal(index, {
                        selected: !goal.selected,
                      })
                    }
                    disabled={busy}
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
                      size={23}
                      color="#824A20"
                    />

                    <Text style={styles.hint}>
                      {goal.selected ? 'Selected' : 'Not selected'}
                    </Text>
                  </TouchableOpacity>

                  <TextInput
                    style={styles.goalTitle}
                    value={goal.title}
                    maxLength={100}
                    multiline
                    editable={goal.selected && !busy}
                    onChangeText={title =>
                      updateGoal(index, { title })
                    }
                  />

                  <TextInput
                    style={styles.goalDescription}
                    value={goal.description}
                    maxLength={250}
                    multiline
                    editable={goal.selected && !busy}
                    onChangeText={description =>
                      updateGoal(index, { description })
                    }
                  />
                </View>
              ))}

              <Text style={styles.hint}>
                Selected goals will use the person and
                verification type chosen above.
              </Text>

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  (busy || selectedGoals.length === 0) &&
                    styles.disabled,
                ]}
                onPress={handleSave}
                disabled={busy || selectedGoals.length === 0}
              >
                {disabled ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.buttonText}>
                    Add {selectedGoals.length} Selected Goals
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 20,
    padding: 14,
    borderRadius: 24,
    borderWidth: 2.5,
    borderColor: '#C7967D',
    backgroundColor: '#FFFDF6',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heading: {
    flex: 1,
    fontFamily: 'Itim',
    fontSize: 19,
    color: '#824A20',
    fontWeight: '700',
  },
  subtitle: {
    fontFamily: 'Itim',
    color: '#824A20',
    fontSize: 14,
    marginTop: 8,
    marginBottom: 10,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#C7967D',
    borderRadius: 18,
    padding: 12,
    minHeight: 85,
    fontFamily: 'Itim',
    fontSize: 15,
    color: '#824A20',
    textAlignVertical: 'top',
  },
  hint: {
    fontFamily: 'Itim',
    fontSize: 12,
    color: '#824A20',
    marginVertical: 4,
  },
  generateButton: {
    backgroundColor: '#729AB5',
    borderRadius: 24,
    padding: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  saveButton: {
    backgroundColor: '#824A20',
    borderRadius: 24,
    padding: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: 'Itim',
    fontWeight: '700',
  },
  results: {
    marginTop: 18,
  },
  goalCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#C7967D',
    borderRadius: 18,
    padding: 12,
    marginBottom: 10,
  },
  selectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  goalTitle: {
    fontFamily: 'Itim',
    color: '#824A20',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 8,
  },
  goalDescription: {
    fontFamily: 'Itim',
    color: '#824A20',
    fontSize: 13,
    marginTop: 6,
  },
  unselected: {
    opacity: 0.5,
  },
  disabled: {
    opacity: 0.5,
  },
  error: {
    fontFamily: 'Itim',
    fontSize: 13,
    color: '#A33030',
    marginTop: 10,
  },
});
