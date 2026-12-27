class GameRun < ApplicationRecord
  STATUSES = %w[started finished submitted rejected].freeze

  belongs_to :game
  belongs_to :player_session
  has_one :score, dependent: :restrict_with_error

  validates :status, inclusion: { in: STATUSES }
  validates :started_at, presence: true

  STATUSES.each do |s|
    define_method(:"#{s}?") { status == s }
  end

  def elapsed_seconds(now = Time.current)
    now - started_at
  end
end
