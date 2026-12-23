import React, { useCallback, useState } from "react";
import { getGoalProofSignedUrl } from "../../../lib/storage";
import { goBackSafely } from '../../../lib/navigation';

import WeeklyInsights from '../../../components/WeeklyInsights';
import { completeGoal } from '../../../lib/goals';

import PetDisplay from '../../../components/PetDisplay';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Dimensions,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import {
  useLocalSearchParams,
  useRouter,
  Stack,
  useFocusEffect,
} from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";

import {
  getCurrentUser,
  getFriendship,
  getFriendId,
  getFriendProfile,
  getFriendshipPet,
  getUserStats,
} from "../../../lib/friendships";

import { getGoals } from "../../../lib/goals";

import {
  getLatestGoalProof,
  approveGoalProof,
  declineGoalProof,
} from "../../../lib/proofs";

interface AccountabilityGoal {
  id: string;
  title: string;
  completed: boolean;
  verifiedByFriend: boolean;
  isVerifiable: boolean;
  assignedToUser: boolean;
  proofId: string | null;
  proofStatus:
    | "pending"
    | "approved"
    | "declined"
    | null;
  proofImageUrl: string | null;
  submittedBy: string | null;
  assignedTo: string | null;
  createdBy: string | null;
  canReview: boolean;
  canSubmit: boolean;
}

export default function FriendshipHomeScreen() {
  const { width: SCREEN_WIDTH } = Dimensions.get("window");
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [fontsLoaded] = useFonts({
    Itim: require("../../../assets/fonts/Itim.ttf"),
  });

  const [friendName, setFriendName] = useState("Friend");
  const [petName, setPetName] = useState("Buttercup");
  const [equippedItem, setEquippedItem] =useState<string | null>(null);
  const [heartCount, setHeartCount] = useState(4);
  const [streakDays, setStreakDays] = useState(15);
  const [coins, setCoins] = useState(410);

  const [goals, setGoals] = useState<AccountabilityGoal[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedGoalForReview, setSelectedGoalForReview] =
    useState<AccountabilityGoal | null>(null);

  const [isReviewModalVisible, setIsReviewModalVisible] =
    useState(false);

  useFocusEffect(
    useCallback(() => {
      loadFriendship();
    }, [id]),
  );

  async function loadFriendship() {
    try {
      setLoading(true);

      if (!id) {
        throw new Error("Friendship ID is missing.");
      }

      const user = await getCurrentUser();

      await getFriendship(id);

      const friendId = await getFriendId(
        id,
        user.id
      );

      const profile = await getFriendProfile(
        friendId
      );

      setFriendName(
        profile?.username || "Buddy"
      );

      const pet = await getFriendshipPet(id);
      setEquippedItem(pet?.equipped_item ?? null);

      if (pet) {
        setPetName(
          pet.name || "Buttercup"
        );

        const health = pet.health ?? 100;

        const hearts = Math.max(
          0,
          Math.min(
            5,
            Math.ceil(health / 20)
          )
        );

        setHeartCount(hearts);
      }

      const stats = await getUserStats(
        user.id
      );

      if (stats) {
        setStreakDays(
          stats.streak_days || 0
        );

        setCoins(
          stats.points || 0
        );
      }

      const goalData = await getGoals(id);

      const formattedGoals =
        await Promise.all(
          (goalData || []).map(
            async (goal: any) => {
              const proof =
                await getLatestGoalProof(
                  goal.id
                );


              const assignedTo =
  goal.assigned_to ?? null;

const createdBy =
  goal.created_by ?? null;

const isForMe =
  String(assignedTo) ===
  String(user.id);

/*
 * You can submit proof when the goal
 * is assigned to you.
 */
const canSubmit =
  String(assignedTo) === String(user.id);

const canReview =
  assignedTo !== null &&
  String(assignedTo) !== String(user.id);

              return {
                id: goal.id,
                title: goal.title,

                isVerifiable:
                  goal.is_verifiable,

                completed:
                  goal.completed_by !== null,

                verifiedByFriend:
                  proof?.status ===
                  "approved",

                assignedToUser:
                  isForMe,

                proofId:
                  proof?.id ?? null,

                proofStatus:
                  proof?.status ?? null,

                proofImageUrl:
                  proof?.image_url ?? null,

                submittedBy:
                  proof?.submitted_by ??
                  null,

                assignedTo,
                createdBy,

                canReview,
                canSubmit,
              };
            },
          ),
        );

      setGoals(
        formattedGoals
      );
    } catch (error) {
      console.error(
        "Failed to load friendship:",
        error
      );

      Alert.alert(
        "Error",
        "Could not load this friendship."
      );
    } finally {
      setLoading(false);
    }
  }

  const handleOpenReviewModal = async (
    goal: AccountabilityGoal
  ) => {
    /*
     * Never open the review screen unless
     * the current user is actually the creator/reviewer.
     */
    if (!goal.canReview) {
      Alert.alert(
        "Not allowed",
        "Only the person who created this goal can review the proof."
      );

      return;
    }

    /*
     * Never allow a user to review their own proof.
     */
    if (
  goal.submittedBy &&
  String(goal.submittedBy) !== String(goal.assignedTo)
) {
      Alert.alert(
        "Not allowed",
        'The proof was not submitted by the assigned user.'
      );

      return;
    }

    if (!goal.proofId) {
      Alert.alert(
        "No proof",
        "There is no proof to review."
      );

      return;
    }

    if (
    goal.proofStatus !== "pending" ||
    !goal.proofImageUrl
  ) {
    Alert.alert(
      "Photo unavailable",
      "There is no pending photo to review."
    );

    return;
  }

  try {
    const signedUrl = await getGoalProofSignedUrl(
      goal.proofImageUrl
    );

    setSelectedGoalForReview({
      ...goal,
      proofImageUrl: signedUrl,
  });

  setIsReviewModalVisible(true);
} catch (error) {
  Alert.alert(
    "Could not access photo",
    error instanceof Error
      ? error.message
      : "Please try again."
  );
}
  };


  const handleCheckOff = async (goalId: string) => {
  try {
    await completeGoal(goalId);

    Alert.alert(
      'Goal Completed!',
      'You earned 10 points.'
    );

    await loadFriendship();

  } catch (error) {
    Alert.alert(
      'Could not complete goal',
      error instanceof Error
        ? error.message
        : 'Please try again.'
    );
  }
};

  const handleApprove = async () => {
    if (
      !selectedGoalForReview?.proofId
    ) {
      return;
    }

    if (
      !selectedGoalForReview.canReview
    ) {
      Alert.alert(
        "Not allowed",
        "Only the goal creator can approve this proof."
      );

      return;
    }

    if (
  selectedGoalForReview.submittedBy !==
  selectedGoalForReview.assignedTo
) {
  Alert.alert(
    'Invalid proof',
    'The proof was not submitted by the assigned user.'
  );

  return;
}

    try {
      await approveGoalProof(
        selectedGoalForReview.proofId
      );

      Alert.alert(
        "Approved!",
        "The goal has been completed and the person who completed it received their reward."
      );

      setIsReviewModalVisible(
        false
      );

      setSelectedGoalForReview(
        null
      );

      await loadFriendship();
    } catch (error: any) {
      console.error(
        "Failed to approve proof:",
        error
      );

      Alert.alert(
        "Approval Failed",
        error?.message ||
          "Could not approve this proof."
      );
    }
  };

  const handleDeny = async () => {
    if (
      !selectedGoalForReview?.proofId
    ) {
      return;
    }

    if (
      !selectedGoalForReview.canReview
    ) {
      Alert.alert(
        "Not allowed",
        "Only the goal creator can decline this proof."
      );

      return;
    }

    if (
  selectedGoalForReview.submittedBy !==
  selectedGoalForReview.assignedTo
) {
  Alert.alert(
    'Invalid proof',
    'The proof was not submitted by the assigned user.'
  );

  return;
}

    try {
      await declineGoalProof(
        selectedGoalForReview.proofId
      );

      Alert.alert(
        "Proof Denied",
        "The proof was declined. Your friend can submit another photo."
      );

      setIsReviewModalVisible(
        false
      );

      setSelectedGoalForReview(
        null
      );

      await loadFriendship();
    } catch (error: any) {
      console.error(
        "Failed to decline proof:",
        error
      );

      Alert.alert(
        "Decline Failed",
        error?.message ||
          "Could not decline this proof."
      );
    }
  };

  const renderHearts = () => {
    const hearts = [];

    for (let i = 1; i <= 5; i++) {
      const isFilled =
        i <= heartCount;

      hearts.push(
        <View
          key={i}
          style={
            styles.heartContainer
          }
        >
          <Ionicons
            name="heart"
            size={20}
            color="#824A20"
            style={
              styles.heartBorder
            }
          />

          <Ionicons
            name="heart"
            size={16}
            color={
              isFilled
                ? "#E57373"
                : "#FCE4EC"
            }
            style={
              styles.heartInner
            }
          />
        </View>,
      );
    }

    return hearts;
  };

  if (
    loading ||
    !fontsLoaded
  ) {
    return (
      <View
        style={
          styles.loadingContainer
        }
      >
        <ActivityIndicator
          size="large"
          color="#824A20"
        />

        <Text
          style={
            styles.loadingText
          }
        >
          Loading friendship...
        </Text>
      </View>
    );
  }

  const friendGoalsToReview = goals.filter(
    (g) =>
      !g.assignedToUser &&
      g.assignedTo !== null
  );

const myGoals = goals.filter(
  (g) => g.assignedToUser
);

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          headerShown: false,
        }}
      />

      {/* HERO AREA */}
      <View
        style={
          styles.fixedHeroContainer
        }
      >
        {/* Header */}
        <View
          style={
            styles.topHeader
          }
        >
          <TouchableOpacity
            onPress={() =>
              goBackSafely()
            }
            style={
              styles.backBtn
            }
          >
            <Ionicons
              name="chevron-back"
              size={28}
              color="#824A20"
            />
          </TouchableOpacity>

          <View
            style={
              styles.titleContainer
            }
          >
            <Text
              style={
                styles.headerTitle
              }
            >
              {friendName}
            </Text>

            <Text
              style={
                styles.headerSubtitle
              }
            >
              & {petName}
            </Text>
          </View>

          <View
            style={
              styles.headerRightActions
            }
          >
            <TouchableOpacity
              style={
                styles.shopBtn
              }
              onPress={() =>
                router.push(
                  `/friendship/${id}/shop`
                )
              }
              activeOpacity={0.8}
            >
              <Ionicons
                name="bag-handle-outline"
                size={16}
                color="#FFFFFF"
              />

              <Text
                style={
                  styles.shopBtnText
                }
              >
                Shop
              </Text>
            </TouchableOpacity>

            <View
              style={
                styles.coinBadge
              }
            >
              <Text
                style={
                  styles.coinText
                }
              >
                ${coins}
              </Text>
            </View>
          </View>
        </View>

        {/* Goat Character */}
        <View
          style={
            styles.goatContainer
          }
        >
          <PetDisplay
            source={require("../../../assets/images/friend/goat-main.png")}
            equippedItem={equippedItem}
            variant="full"
            style={styles.goatImage}
          />
        </View>

        {/* Hearts and Streak Row */}
        <View
          style={
            styles.statusRow
          }
        >
          <View
            style={
              styles.heartsRow
            }
          >
            {renderHearts()}
          </View>

          <View
            style={
              styles.streakBadge
            }
          >
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color="#824A20"
            />

            <Text
              style={
                styles.streakText
              }
            >
              {streakDays}-Day Streak
            </Text>
          </View>
        </View>
      </View>

      {/* SVG GREEN HILL ARCH */}
      <View
        style={
          styles.hillArchWrapper
        }
      >
        <Svg
          height="40"
          width={SCREEN_WIDTH}
          viewBox={`0 0 ${SCREEN_WIDTH} 40`}
        >
          <Path
            d={`M 0,40 Q ${
              SCREEN_WIDTH / 2
            },-10 ${
              SCREEN_WIDTH
            },40 Z`}
            fill="#A1C99B"
          />
        </Svg>
      </View>

      {/* SCROLLABLE CARD SHEET */}
      <ScrollView
        style={
          styles.scrollSheet
        }
        showsVerticalScrollIndicator={
          false
        }
      >
        <View
          style={
            styles.scrollContent
          }
        >

        {typeof id === 'string' && (
          <WeeklyInsights
            key={id}
            friendshipId={id}
          />
        )}
          {/* GOALS FOR FRIEND */}
          <Text
            style={
              styles.sectionTitle
            }
          >
            {friendName}'s Goals
          </Text>

          {friendGoalsToReview.length ===
          0 ? (
            <View
              style={[
                styles.goalCard,
                styles.friendGoalCard,
              ]}
            >
              <View
                style={
                  styles.goalInfo
                }
              >
                <Text
                  style={
                    styles.goalTitle
                  }
                >
                  No Goals Yet!
                </Text>

                <Text
                  style={
                    styles.goalSubtext
                  }
                >
                  Verification: Self-Checked
                </Text>
              </View>
            </View>
          ) : (
            friendGoalsToReview.map(
              (item) => (
                <View
                  key={item.id}
                  style={[
                    styles.goalCard,
                    styles.friendGoalCard,
                    item.completed &&
                      styles.completedGoalCard,
                  ]}
                >
                  <View
                    style={
                      styles.goalInfo
                    }
                  >
                    <Text
                      style={
                        styles.goalTitle
                      }
                    >
                      {item.title}
                    </Text>

                    <Text
                      style={
                        styles.goalSubtext
                      }
                    >
                      Type:{" "}
                      {item.isVerifiable
                        ? "Photo Verification"
                        : "Self Check-Off"}
                    </Text>
                  </View>

                  {item.completed ? (
                    <View style={styles.actionBtnGray}>
                      <Text style={styles.actionBtnText}>
                        Completed
                      </Text>
                    </View>
                  ) : item.isVerifiable &&
                    item.proofStatus === "pending" &&
                    item.proofId &&
                    item.canReview &&
                    item.submittedBy === item.assignedTo ? (
                    <TouchableOpacity
                      style={styles.actionBtnBlue}
                      onPress={() => handleOpenReviewModal(item)}
                    >
                      <Text style={styles.actionBtnText}>
                        Check Photo
                      </Text>
                    </TouchableOpacity>
                  ) : item.isVerifiable && item.canReview ? (
                    <View style={styles.actionBtnGray}>
                      <Text
                        style={[
                          styles.actionBtnText,
                          { textAlign: "center" },
                        ]}
                      >
                        {item.proofStatus === "declined"
                          ? "Waiting for\nresubmission"
                          : "Waiting for\nsubmission"}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ),
            )
          )}

          {/* YOUR GOALS */}
          <Text
            style={[
              styles.sectionTitle,
              {
                marginTop: 24,
              },
            ]}
          >
            Your Goals
          </Text>

          {myGoals.length === 0 ? (
            <View
              style={[
                styles.goalCard,
                styles.myGoalCard,
              ]}
            >
              <View
                style={
                  styles.goalInfo
                }
              >
                <Text
                  style={
                    styles.goalTitle
                  }
                >
                  No goals created yet
                </Text>

                <Text
                  style={
                    styles.goalSubtext
                  }
                >
                  Verification: Photo approval from{" "}
                  {friendName}
                </Text>
              </View>
            </View>
          ) : (
            myGoals.map(
              (item) => (
                <View
                  key={item.id}
                  style={[
                    styles.goalCard,
                    styles.myGoalCard,
                    item.completed &&
                      styles.completedGoalCard,
                  ]}
                >
                  <View
                    style={
                      styles.goalInfo
                    }
                  >
                    <Text
                      style={
                        styles.goalTitle
                      }
                    >
                      {item.title}
                    </Text>

                    <Text
                      style={
                        styles.goalSubtext
                      }
                    >
                      Type:{" "}
                      {item.isVerifiable
                        ? "Photo Verification"
                        : "Self Check-Off"}
                    </Text>
                  </View>

                  {item.completed ? (
                    <View style={styles.actionBtnGray}>
                      <Text style={styles.actionBtnText}>
                        Done!
                      </Text>
                    </View>
                  ) : !item.isVerifiable && item.canSubmit ? (
                    <TouchableOpacity
                      style={styles.actionBtnBlue}
                      activeOpacity={0.8}
                      onPress={() => void handleCheckOff(item.id)}
                    >
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={18}
                        color="#FFFFFF"
                        style={{ marginRight: 4 }}
                      />

                      <Text style={styles.actionBtnText}>
                        Complete
                      </Text>
                    </TouchableOpacity>
                  ) : item.isVerifiable &&
                    item.canSubmit &&
                    item.proofStatus === "pending" ? (
                    <View style={styles.actionBtnGray}>
                      <Ionicons
                        name="time-outline"
                        size={18}
                        color="#FFFFFF"
                      />

                      <Text
                        style={[
                          styles.actionBtnText,
                          { textAlign: "center" },
                        ]}
                      >
                        Pending{"\n"}Approval
                      </Text>
                    </View>
                  ) : item.isVerifiable &&
                    item.canSubmit &&
                    (
                      item.proofStatus === null ||
                      item.proofStatus === "declined"
                    ) ? (
                    <TouchableOpacity
                      style={styles.actionBtnBlue}
                      onPress={() =>
                        router.push({
                          pathname: "/friendship/[id]/camera",
                          params: {
                            id: id as string,
                            goalId: item.id,
                            goalTitle: item.title,
                          },
                        })
                      }
                    >
                      <Ionicons
                        name="camera-outline"
                        size={18}
                        color="#FFFFFF"
                        style={{ marginRight: 4 }}
                      />

                      <View>
                        {item.proofStatus === "declined" && (
                          <Text
                            style={{
                              fontFamily: "Itim",
                              fontSize: 12,
                              color: "#FFFFFF",
                              textAlign: "center",
                            }}
                          >
                            Photo rejected
                          </Text>
                        )}

                        <Text style={styles.actionBtnText}>
                          {item.proofStatus === "declined"
                            ? "Resubmit Photo"
                            : "Take Proof"}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ),
            )
          )}

          {/* ADD GOAL BUTTON */}
          <TouchableOpacity
            style={
              styles.addGoalCardBtn
            }
            onPress={() =>
              router.push(
                `/friendship/${id}/create-goal`
              )
            }
            activeOpacity={0.8}
          >
            <Ionicons
              name="add"
              size={32}
              color="#C7967D"
            />

            <Text
              style={
                styles.addGoalCardText
              }
            >
              Add Goal
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* CHECK GOAL PROOF MODAL */}
      <Modal
        visible={
          isReviewModalVisible
        }
        transparent={true}
        animationType="fade"
        onRequestClose={() =>
          setIsReviewModalVisible(
            false
          )
        }
      >
        <View
          style={
            styles.modalOverlay
          }
        >
          <View
            style={
              styles.modalContent
            }
          >
            <View
              style={
                styles.modalHeader
              }
            >
              <Text
                style={
                  styles.modalTitle
                }
              >
                Check Goal
              </Text>

              <TouchableOpacity
                onPress={() =>
                  setIsReviewModalVisible(
                    false
                  )
                }
              >
                <Ionicons
                  name="close"
                  size={24}
                  color="#C7967D"
                />
              </TouchableOpacity>
            </View>

            <View
              style={
                styles.modalGoalBox
              }
            >
              <Text
                style={
                  styles.modalGoalLabel
                }
              >
                Goal:
              </Text>

              <Text
                style={
                  styles.modalGoalText
                }
              >
                {selectedGoalForReview?.title ||
                  "Walk outside for 10 min"}
              </Text>
            </View>

            <View
              style={
                styles.modalImageFrame
              }
            >
              {selectedGoalForReview?.proofImageUrl ? (
                <Image
                  source={{
                    uri:
                      selectedGoalForReview.proofImageUrl,
                  }}
                  style={
                    styles.proofImage
                  }
                  resizeMode="cover"
                />
              ) : (
                <Ionicons
                  name="camera-outline"
                  size={64}
                  color="#824A20"
                />
              )}
            </View>

            <View
              style={
                styles.modalActionsRow
              }
            >
              <TouchableOpacity
                style={
                  styles.approveBtn
                }
                onPress={
                  handleApprove
                }
              >
                <Text
                  style={
                    styles.modalBtnText
                  }
                >
                  Approve
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={
                  styles.denyBtn
                }
                onPress={
                  handleDeny
                }
              >
                <Text
                  style={
                    styles.modalBtnText
                  }
                >
                  Deny
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#D2E7F5",
  },

  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#D2E7F5",
  },

  loadingText: {
    fontFamily: "Itim",
    marginTop: 12,
    fontSize: 16,
    color: "#824A20",
  },

  fixedHeroContainer: {
    backgroundColor: "#D2E7F5",
    paddingTop: 54,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },

  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  backBtn: {
    padding: 4,
  },

  titleContainer: {
    flex: 1,
    marginLeft: 8,
  },

  headerTitle: {
    fontFamily: "Itim",
    fontSize: 26,
    fontWeight: "700",
    color: "#824A20",
    lineHeight: 28,
  },

  headerSubtitle: {
    fontFamily: "Itim",
    fontSize: 18,
    color: "#824A20",
  },

  headerRightActions: {
    alignItems: "flex-end",
    gap: 6,
  },

  shopBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#C7967D",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    gap: 4,
  },

  shopBtnText: {
    fontFamily: "Itim",
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  coinBadge: {
    backgroundColor: "#FFFDF6",
    borderWidth: 2,
    borderColor: "#C7967D",
    paddingHorizontal: 12,
    paddingVertical: 2,
    borderRadius: 14,
  },

  coinText: {
    fontFamily: "Itim",
    fontSize: 13,
    fontWeight: "700",
    color: "#824A20",
  },

  goatContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    height: 160,
  },

  goatImage: {
    width: 200,
    height: 160,
  },

  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    paddingHorizontal: 6,
  },

  heartsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  heartContainer: {
    width: 22,
    height: 22,
    justifyContent: "center",
    alignItems: "center",
  },

  heartBorder: {
    position: "absolute",
  },

  heartInner: {
    position: "absolute",
  },

  streakBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  streakText: {
    fontFamily: "Itim",
    fontSize: 15,
    fontWeight: "700",
    color: "#824A20",
  },

  hillArchWrapper: {
    width: "100%",
    height: 35,
    backgroundColor: "transparent",
    overflow: "hidden",
  },

  scrollSheet: {
    flex: 1,
    backgroundColor: "#A1C99B",
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },

  sectionTitle: {
    fontFamily: "Itim",
    fontSize: 18,
    fontWeight: "700",
    color: "#824A20",
    marginBottom: 12,
  },

  goalCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 28,
    borderWidth: 3,
    borderColor: "#C7967D",
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginBottom: 12,
  },

  friendGoalCard: {
    backgroundColor: "#FFEBB9",
  },

  myGoalCard: {
    backgroundColor: "#FFFDF6",
  },

  completedGoalCard: {
    backgroundColor: "#E4DED4",
  },

  goalInfo: {
    flex: 1,
    marginRight: 10,
  },

  goalTitle: {
    fontFamily: "Itim",
    fontSize: 16,
    fontWeight: "700",
    color: "#824A20",
  },

  goalSubtext: {
    fontFamily: "Itim",
    fontSize: 11,
    color: "#824A20",
    marginTop: 2,
  },

  actionBtnBlue: {
    flexDirection: "row",
    backgroundColor: "#729AB5",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },

  actionBtnGray: {
    backgroundColor: "#A3A099",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },

  actionBtnText: {
    fontFamily: "Itim",
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  addGoalCardBtn: {
    backgroundColor: "#FFFDF6",
    borderWidth: 3,
    borderColor: "#C7967D",
    borderRadius: 28,
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },

  addGoalCardText: {
    fontFamily: "Itim",
    fontSize: 16,
    fontWeight: "700",
    color: "#824A20",
    marginTop: -2,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },

  modalContent: {
    width: "100%",
    backgroundColor: "#FFFDF6",
    borderRadius: 28,
    borderWidth: 3,
    borderColor: "#C7967D",
    padding: 20,
  },

  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },

  modalTitle: {
    fontFamily: "Itim",
    fontSize: 22,
    fontWeight: "700",
    color: "#824A20",
  },

  modalGoalBox: {
    backgroundColor: "#FFF8EC",
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#C7967D",
    padding: 14,
    marginBottom: 16,
  },

  modalGoalLabel: {
    fontFamily: "Itim",
    fontSize: 14,
    color: "#824A20",
  },

  modalGoalText: {
    fontFamily: "Itim",
    fontSize: 16,
    fontWeight: "700",
    color: "#824A20",
    marginTop: 4,
  },

  modalImageFrame: {
    height: 240,
    backgroundColor: "#FFEBB9",
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#C7967D",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },

  proofImage: {
    width: "100%",
    height: "100%",
    borderRadius: 18,
  },

  modalActionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },

  approveBtn: {
    flex: 1,
    backgroundColor: "#729AB5",
    paddingVertical: 12,
    borderRadius: 20,
    alignItems: "center",
  },

  denyBtn: {
    flex: 1,
    backgroundColor: "#D9777F",
    paddingVertical: 12,
    borderRadius: 20,
    alignItems: "center",
  },

  modalBtnText: {
    fontFamily: "Itim",
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});