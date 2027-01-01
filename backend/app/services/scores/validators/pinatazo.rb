module Scores
  module Validators
    class Pinatazo < Base
      # Mirrors frontend/src/games/pinatazo/config.ts. Override per game via games.config.
      GAME_DEFAULTS = {
        "max_score" => 10_000_000,
        "lives" => 3,
        "first_wave" => 6,
        "wave_growth" => 2,
        "max_wave" => 20,
        "points_per_pinata" => [20, 60],  # cheapest and dearest
        "points_per_candy" => [10, 50],   # multiplier 1 to 5
        "max_candies_per_pinata" => 4,
        "points_per_level" => 200,        # times the level completed
        "max_shots_per_second" => 4
      }.freeze

      private

      def check_game_rules
        level = int_stat("level")
        completed = int_stat("levelsCompleted")
        broken = int_stat("broken")
        candies = int_stat("candies")
        streak = int_stat("bestStreak")
        seconds = int_stat("timeSeconds")
        return if [level, completed, broken, candies, streak, seconds].any?(&:nil?)

        # Also bounds the sums below.
        return fail!("stats_inconsistent") unless level == completed + 1 && completed <= broken + cfg("lives")

        # Each piñata that got through cost a life.
        fail!("stats_inconsistent") unless broken.between?(pinatas_in(completed) - cfg("lives"), pinatas_in(level))
        fail!("stats_inconsistent") if candies > broken * cfg("max_candies_per_pinata") || streak > candies
        fail!("stats_inconsistent") if seconds > elapsed + cfg("clock_tolerance_seconds")
        fail!("score_inconsistent") unless @score.between?(*score_range(broken, candies, completed))
        fail!("score_too_fast") if broken > cfg("max_shots_per_second") * (elapsed + cfg("clock_tolerance_seconds"))
      end

      # Total in waves 1..n.
      def pinatas_in(waves)
        (0...waves).sum { |i| [cfg("first_wave") + i * cfg("wave_growth"), cfg("max_wave")].min }
      end

      def score_range(broken, candies, completed)
        bonus = cfg("points_per_level") * completed * (completed + 1) / 2
        [0, 1].map { |i| broken * cfg("points_per_pinata")[i] + candies * cfg("points_per_candy")[i] + bonus }
      end
    end
  end
end
