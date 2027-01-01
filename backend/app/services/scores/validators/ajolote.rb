module Scores
  module Validators
    class Ajolote < Base
      # Mirrors frontend/src/games/ajolote/config.ts. Override per game via games.config.
      GAME_DEFAULTS = {
        "max_score" => 10_000_000,
        "flowers_per_level" => 3,
        "points_per_flower" => 100,
        "max_moisture_bonus" => 50,
        "points_per_level" => 250,       # times the level completed
        "hops_per_flower" => 22,         # 11 rows up and 11 back
        "min_seconds_per_hop" => 0.1
      }.freeze

      private

      def check_game_rules
        level = int_stat("level")
        completed = int_stat("levelsCompleted")
        flowers = int_stat("flowers")
        hops = int_stat("hops")
        seconds = int_stat("timeSeconds")
        return if [level, completed, flowers, hops, seconds].any?(&:nil?)

        fail!("stats_inconsistent") unless completed == flowers / cfg("flowers_per_level")
        fail!("stats_inconsistent") unless level == completed + 1
        fail!("stats_inconsistent") if hops < flowers * cfg("hops_per_flower")
        fail!("stats_inconsistent") if seconds > elapsed + cfg("clock_tolerance_seconds")
        fail!("score_inconsistent") unless @score.between?(*score_range(flowers, completed))
        fail!("score_too_fast") if hops * cfg("min_seconds_per_hop") > elapsed + cfg("clock_tolerance_seconds")
      end

      def score_range(flowers, completed)
        least = flowers * cfg("points_per_flower") + cfg("points_per_level") * completed * (completed + 1) / 2
        [least, least + flowers * cfg("max_moisture_bonus")]
      end
    end
  end
end
