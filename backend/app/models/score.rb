class Score < ApplicationRecord
  NAME_MAX = 20
  LEADERBOARD_SIZE = 5

  belongs_to :game
  belongs_to :game_run

  validates :score, numericality: { only_integer: true, greater_than_or_equal_to: 0 }
  validates :player_name, presence: true, length: { maximum: NAME_MAX }
  validates :achieved_at, :session_identifier, presence: true
  validates :game_run_id, uniqueness: true

  # Ranking rule (documented): higher score first; on equal scores the EARLIER achievement ranks higher;
  # `id` makes the order total and deterministic.
  scope :ranked, -> { order(score: :desc, achieved_at: :asc, id: :asc) }
end
