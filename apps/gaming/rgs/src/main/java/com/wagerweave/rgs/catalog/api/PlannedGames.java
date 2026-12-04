package com.wagerweave.rgs.catalog.api;

import java.time.OffsetDateTime;
import java.util.List;

public interface PlannedGames {

    record Entry(String key, String title, String family) {
    }

    record Game(String key, String title, String family, String createdBy, OffsetDateTime createdAt) {
    }

    List<Game> list();

    Game add(Entry entry, String staff);

}
