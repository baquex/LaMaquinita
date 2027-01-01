module Scores
  module Validators
    class Xolo < Base
      # Mirrors frontend/src/games/xolo/config.ts and its street. Override per game via games.config.
      GAME_DEFAULTS = {
        "max_score" => 10_000_000,
        "crumbs_per_level" => 201,
        "chiles_per_level" => 4,
        "treats_per_level" => 2,
        "points_per_crumb" => 10,
        "points_per_chile" => 50,
        "points_per_cat" => [200, 400, 800, 1600], # the first, second... caught with one chile
        "points_per_treat" => [100, 1000],         # cheapest and dearest
        "max_tiles_per_second" => 6.9
      }.freeze

      private

      def check_game_rules
        level = int_stat("level")
        completed = int_stat("levelsCompleted")
        crumbs = int_stat("crumbs")
        chiles = int_stat("chiles")
        cats = int_stat("catsCaught")
        treats = int_stat("treats")
        seconds = int_stat("timeSeconds")
        return if [level, completed, crumbs, chiles, cats, treats, seconds].any?(&:nil?)

        per_level = cfg("crumbs_per_level") + cfg("chiles_per_level")
        consistent = level == completed + 1 &&
                     crumbs.between?(cfg("crumbs_per_level") * completed, cfg("crumbs_per_level") * level) &&
                     chiles.between?(cfg("chiles_per_level") * completed, cfg("chiles_per_level") * level) &&
                     crumbs + chiles < per_level * level &&
                     cats <= chiles * cfg("points_per_cat").size &&
                     treats <= cfg("treats_per_level") * level
        available = elapsed + cfg("clock_tolerance_seconds")
        fail!("stats_inconsistent") unless consistent && seconds <= available
        fail!("score_inconsistent") unless @score.between?(*score_range(crumbs, chiles, cats, treats))
        # Every bite is on its own tile.
        fail!("score_too_fast") if crumbs + chiles > cfg("max_tiles_per_second") * available
      end

      def score_range(crumbs, chiles, cats, treats)
        fixed = crumbs * cfg("points_per_crumb") + chiles * cfg("points_per_chile")
        chain = cfg("points_per_cat")
        # Least: cats spread evenly over the chiles. Most: as many full chains as possible.
        least = chain.each_with_index.sum { |points, i| (cats - i * chiles).clamp(0, chiles) * points }
        most = cats / chain.size * chain.sum + chain.first(cats % chain.size).sum
        low, high = cfg("points_per_treat")
        [fixed + least + treats * low, fixed + most + treats * high]
      end
    end
  end
end
