module Scores
  class Leaderboard
    def initialize(game)
      @game = game
    end

    def top
      @game.scores.ranked.limit(Score::LEADERBOARD_SIZE)
    end

    # A score qualifies if the board has room or it strictly beats the lowest entry.
    # A tie with 5th place does not qualify: the earlier achievement keeps the spot (see Score.ranked).
    def qualifies?(value)
      return false unless value.positive?

      entries = top.pluck(:score)
      entries.size < Score::LEADERBOARD_SIZE || value > entries.last
    end

    # 1-based rank a new score of `value` achieved now would take (ties rank below existing equal scores).
    def rank_for(value)
      @game.scores.where("score >= ?", value).count + 1
    end
  end
end
