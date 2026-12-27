# Anonymous player identity. The client holds a random bearer token; only its
# SHA-256 digest is stored, so a database leak does not expose usable tokens.
class PlayerSession < ApplicationRecord
  TOUCH_INTERVAL = 5.minutes

  has_many :game_runs, dependent: :restrict_with_error

  validates :token_digest, presence: true, uniqueness: true

  # Returns [session, raw_token]. The raw token is only available here.
  def self.issue!
    token = SecureRandom.urlsafe_base64(32)
    session = create!(token_digest: digest(token), last_seen_at: Time.current)
    [session, token]
  end

  def self.authenticate(token)
    return nil if token.blank? || token.length > 128

    session = find_by(token_digest: digest(token))
    session&.touch_last_seen
    session
  end

  def self.digest(token)
    Digest::SHA256.hexdigest(token)
  end

  def touch_last_seen
    return if last_seen_at && last_seen_at > TOUCH_INTERVAL.ago

    update_column(:last_seen_at, Time.current)
  end
end
