module Scores
  module Validators
    class Breakout < Base
      # Mirrors frontend/src/games/breakout/config (layout sizes, brick points). Override per game via games.config.
      GAME_DEFAULTS = {
        "bricks_per_level" => [50, 48, 25, 30, 30, 50, 50, 30, 25, 50],
        "max_points_per_brick" => 7,
        "levels_to_win" => 10,
        "max_bricks_per_second" => 5
      }.freeze

      private

      def check_game_rules
        level = int_stat("level")
        completed = int_stat("levelsCompleted")
        bricks = int_stat("bricksDestroyed")
        seconds = int_stat("timeSeconds")
        return if [level, completed, bricks, seconds].any?(&:nil?)

        fail!("invalid_stats") if level < 1 || level > cfg("levels_to_win")
        fail!("invalid_stats") unless [level - 1, level].include?(completed)
        return if @errors.include?("invalid_stats")

        check_extra_stats(bricks)

        fail!("score_inconsistent") if @score > bricks * cfg("max_points_per_brick") || @score < bricks
        fail!("stats_inconsistent") if bricks < bricks_through(completed) || bricks > bricks_through(level)
        fail!("stats_inconsistent") if seconds > elapsed + cfg("clock_tolerance_seconds")
        fail!("score_too_fast") if bricks > cfg("max_bricks_per_second") * (elapsed + cfg("clock_tolerance_seconds"))
      end

      # Optional Phase 5 stats: validated when present. Each destroyed brick drops at most one capsule,
      # and a combo can't exceed the bricks destroyed.
      def check_extra_stats(bricks)
        %w[powerUpsCollected maxCombo].each do |key|
          next unless @stats.key?(key)

          value = int_stat(key)
          fail!("stats_inconsistent") if value && value > bricks
        end
      end

      # Total bricks in levels 1..n (layouts repeat after the last one).
      def bricks_through(n)
        sizes = cfg("bricks_per_level")
        (1..n).sum { |l| sizes[(l - 1) % sizes.size] }
      end
    end
  end
end
