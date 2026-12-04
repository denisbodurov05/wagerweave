package com.wagerweave.rgs.catalog.services;

import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.catalog.api.PlannedGames;
import com.wagerweave.rgs.catalog.repositories.PlannedGameRepository;
import io.grpc.Status;
import java.util.List;
import java.util.Set;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class PlannedGameService implements PlannedGames {

    private static final Set<String> FAMILIES = Set.of("Slots", "Arcade", "Table");

    private final PlannedGameRepository games;

    PlannedGameService(PlannedGameRepository games) {
        this.games = games;
    }

    @Override
    public List<Game> list() {
        return games.list();
    }

    @Override
    public Game add(Entry entry, String staff) {
        String title = entry.title() == null ? "" : entry.title().strip();
        if (entry.key() == null || !OfferCatalog.validKey(entry.key()) || title.isEmpty() || title.length() > 100
                || title.codePoints().anyMatch(Character::isISOControl) || entry.family() == null
                || !FAMILIES.contains(entry.family())) {
            throw Status.INVALID_ARGUMENT.withDescription("Provide a game title, a unique key, and a category.")
                .asRuntimeException();
        }
        return games.add(new Entry(entry.key(), title, entry.family()), staff)
            .orElseThrow(
                    () -> Status.ALREADY_EXISTS.withDescription("Game key is already in use.").asRuntimeException());
    }

}
