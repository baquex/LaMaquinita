module Scores
  module Validators
    # Plausibility checks for a finished run. Subclasses add game-specific rules.
    # IMPORTANT: the game simulation runs in the browser, so this can only reject implausible or
    # tampered submissions; it cannot prove a run was played honestly. See docs/anticheat.md.
    class Base
      DEFAULTS = { "min_play_seconds" => 2, "clock_tolerance_seconds" => 5, "max_score" => 1_000_000 }.freeze

      def initialize(game, run, score, stats, now: Time.current)
        @config = DEFAULTS.merge(self.class::GAME_DEFAULTS, game.config || {})
        @run = run
        @score = score
        @stats = stats
        @now = now
        @errors = []
      end

      GAME_DEFAULTS = {}.freeze

      # Returns an array of stable error codes; empty means plausible.
      def call
        return ["invalid_score"] unless @score.is_a?(Integer) && @score >= 0
        return ["invalid_stats"] unless @stats.is_a?(Hash)

        @errors << "score_too_high" if @score > cfg("max_score")
        @errors << "run_too_short" if elapsed < cfg("min_play_seconds")
        check_game_rules
        @errors.uniq
      end

      private

      def check_game_rules; end

      def cfg(key) = @config.fetch(key)
      def elapsed = @run.elapsed_seconds(@now)
      def fail!(code) = @errors << code

      def int_stat(key)
        v = @stats[key]
        return v if v.is_a?(Integer) && v >= 0 && v <= 1_000_000

        fail!("invalid_stats")
        nil
      end
    end
  end
end
