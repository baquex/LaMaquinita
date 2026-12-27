class Game < ApplicationRecord
  STATUSES = %w[available coming_soon].freeze

  has_many :scores, dependent: :restrict_with_error
  has_many :game_runs, dependent: :restrict_with_error

  validates :slug, presence: true, uniqueness: true,
                   format: { with: /\A[a-z0-9]+(-[a-z0-9]+)*\z/ }
  validates :name, presence: true
  validates :status, inclusion: { in: STATUSES }

  scope :ordered, -> { order(:position, :id) }

  def available?
    status == "available"
  end
end
