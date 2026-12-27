class GameSerializer
  def self.call(game)
    {
      slug: game.slug,
      name: game.name,
      description: game.description,
      thumbnail_url: game.thumbnail_url,
      status: game.status
    }
  end
end
