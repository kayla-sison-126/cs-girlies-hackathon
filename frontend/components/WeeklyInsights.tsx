import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import {
  getWeeklyInsights,
  type WeeklyInsightsResult,
} from '../lib/insights';

interface Props {
  friendshipId: string;
}

export default function WeeklyInsights({
  friendshipId,
}: Props) {
  const [result, setResult] =
    useState<WeeklyInsightsResult | null>(null);

  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setResult(null);
    setError('');
    setExpanded(false);
  }, [friendshipId]);

  async function generateInsights() {
    if (loading) return;

    try {
      setLoading(true);
      setError('');

      const response = await getWeeklyInsights(friendshipId);

      setResult(response);
    } catch (err) {
      console.warn(
        'Weekly insights request failed:',
        err instanceof Error ? err.message : 'Unknown error'
        );

      setError(
        err instanceof Error
          ? err.message
          : 'Could not load your weekly recap.'
      );
    } finally {
      setLoading(false);
    }
  }

  function statCard(value: string | number, label: string) {
    return (
      <View style={styles.statCard}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => setExpanded(!expanded)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
      >
        <Ionicons name="sparkles" size={24} color="#824A20" />

        <View style={styles.headerText}>
          <Text style={styles.title}>Weekly Recap</Text>
          <Text style={styles.subtitle}>
            See how you and your buddy are doing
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
          <Text style={styles.period}>
            Last 7 days · UTC
          </Text>

          {result && (
            <>
              <View style={styles.statRow}>
                {statCard(
                  result.stats.goals_completed,
                  'Goals completed'
                )}

                {statCard(
                  result.stats.goals_created,
                  'Goals created'
                )}
              </View>

              <View style={styles.statRow}>
                {statCard(
                  result.stats.completion_rate === null
                    ? '—'
                    : `${result.stats.completion_rate}%`,
                  'New goals completed'
                )}

                {statCard(
                  `${result.stats.active_days}/7`,
                  'Active days'
                )}
              </View>

              <View style={styles.insightBox}>
                <Text style={styles.insightTitle}>
                  ✨ AI Insights
                </Text>

                <Text style={styles.insightText}>
                  {result.insight || result.message}
                </Text>
              </View>
            </>
          )}

          {!!error && (
            <Text style={styles.error}>{error}</Text>
          )}

          <TouchableOpacity
            style={[
              styles.button,
              loading && styles.disabled,
            ]}
            onPress={generateInsights}
            disabled={loading}
            accessibilityRole="button"
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                {result ? 'Refresh Recap' : 'Generate Recap'}
              </Text>
            )}
          </TouchableOpacity>

          <Text style={styles.privacyNote}>
            AI receives only aggregate goal statistics,
            not names, goal descriptions or photos.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FCF9EF',
    borderColor: '#C7967D',
    borderWidth: 3,
    borderRadius: 24,
    padding: 16,
    marginBottom: 20,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  headerText: {
    flex: 1,
  },

  title: {
    fontFamily: 'Itim',
    fontSize: 24,
    color: '#824A20',
  },

  subtitle: {
    fontFamily: 'Itim',
    fontSize: 14,
    color: '#9D755C',
  },

  content: {
    marginTop: 16,
    gap: 12,
  },

  period: {
    fontFamily: 'Itim',
    fontSize: 14,
    color: '#824A20',
  },

  statRow: {
    flexDirection: 'row',
    gap: 10,
  },

  statCard: {
    flex: 1,
    backgroundColor: '#E4EEDB',
    padding: 14,
    borderRadius: 16,
    alignItems: 'center',
  },

  statValue: {
    fontFamily: 'Itim',
    fontSize: 30,
    color: '#456647',
  },

  statLabel: {
    fontFamily: 'Itim',
    fontSize: 13,
    color: '#456647',
    textAlign: 'center',
  },

  insightBox: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E7D9CA',
  },

  insightTitle: {
    fontFamily: 'Itim',
    fontSize: 20,
    color: '#824A20',
    marginBottom: 8,
  },

  insightText: {
    fontFamily: 'Itim',
    fontSize: 16,
    lineHeight: 23,
    color: '#824A20',
  },

  button: {
    backgroundColor: '#739CB5',
    borderRadius: 24,
    padding: 12,
    alignItems: 'center',
  },

  buttonText: {
    fontFamily: 'Itim',
    fontSize: 17,
    color: '#FFFFFF',
  },

  disabled: {
    opacity: 0.6,
  },

  error: {
    fontFamily: 'Itim',
    color: '#B94A48',
    fontSize: 15,
  },

  privacyNote: {
    fontFamily: 'Itim',
    fontSize: 12,
    color: '#9D755C',
    textAlign: 'center',
  },
});
