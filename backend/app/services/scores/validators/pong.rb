module Scores
  module Validators
    class Pong < Base
      # Mirrors frontend/src/games/pong/config.ts. Override per game via games.config.
      GAME_DEFAULTS = {
        "points_to_win" => 11,
        "points_per_return" => 10,
        "points_per_point" => 100,
        "points_per_margin" => 100,
        "min_seconds_per_return" => 1.2, # at top speed the ball needs 1.3 s to go to the computer and back
        "min_seconds_per_point" => 0.8   # from the serve to the end of the court
      }.freeze

      private

      def check_game_rules
        won = int_stat("pointsWon")
        lost = int_stat("pointsLost")
        returns = int_stat("returns")
        rally = int_stat("longestRally")
        seconds = int_stat("timeSeconds")
        return if [won, lost, returns, rally, seconds].any?(&:nil?)

        target = cfg("points_to_win")
        fail!("stats_inconsistent") if won > target || lost > target || (won == target && lost == target)
        # The longest rally is one of them, and no rally is longer than it (one may be unfinished).
        fail!("stats_inconsistent") unless returns.between?(rally, rally * (won + lost + 1))
        fail!("stats_inconsistent") if seconds > elapsed + cfg("clock_tolerance_seconds")
        fail!("score_inconsistent") unless @score == expected_score(won, lost, returns)
        fail!("score_too_fast") if min_seconds(won + lost, returns) > elapsed + cfg("clock_tolerance_seconds")
      end

      def expected_score(won, lost, returns)
        margin = won == cfg("points_to_win") ? won - lost : 0
        returns * cfg("points_per_return") + won * cfg("points_per_point") + margin * cfg("points_per_margin")
      end

      def min_seconds(points, returns)
        points * cfg("min_seconds_per_point") + returns * cfg("min_seconds_per_return")
      end
    end
  end
end
