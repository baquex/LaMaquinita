class CreatePlayerSessions < ActiveRecord::Migration[8.1]
  def change
    create_table :player_sessions, id: :uuid do |t|
      # SHA-256 hex digest of the bearer token; the raw token is never stored.
      t.string :token_digest, null: false
      t.datetime :last_seen_at
      t.timestamps
    end

    add_index :player_sessions, :token_digest, unique: true
  end
end
