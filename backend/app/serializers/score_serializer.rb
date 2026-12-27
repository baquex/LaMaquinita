class ScoreSerializer
  def self.call(score, rank:)
    { rank: rank, player_name: score.player_name, score: score.score, achieved_at: score.achieved_at.iso8601 }
  end

  def self.list(scores)
    scores.each_with_index.map { |s, i| call(s, rank: i + 1) }
  end
end
