/**
 * Descriptions of the goal and hobby buttons.
 */
export const GOAL_TIP = "Goal: when an action slot becomes free, goals are resumed first, before waiting tasks and hobbies. Pressing the button only sets or removes the mark, the task itself is neither started nor stopped. If there is no room for one more goal, the oldest one loses its mark.";
export const HOBBY_TIP = "Hobby: takes a free action slot only if no goal or waiting task can use it. Pressing the button only sets or removes the mark, the task itself is neither started nor stopped. If there is no room for one more hobby, the oldest one loses its mark.";

/** In the lists of goals and hobbies the same buttons move a task to the other list. */
export const TO_GOALS_TIP = "Moves the task from hobbies to goals: when an action slot becomes free, goals are resumed first. The task itself is neither started nor stopped. If there is no room for one more goal, the oldest one loses its mark.";
export const TO_HOBBIES_TIP = "Moves the task from goals to hobbies: it will take a free action slot only if no goal or waiting task can use it. The task itself is neither started nor stopped. If there is no room for one more hobby, the oldest one loses its mark.";
