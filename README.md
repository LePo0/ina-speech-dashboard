# ina-speech-dashboard

## Données

Source : « Temps de parole des hommes et des femmes à la télévision et à la radio »
(INA, data.gouv.fr, Licence Ouverte). Fichier brut : `data/raw/speech.csv` (ignoré par git).

### Structure

- **Grain** : une ligne = une chaîne × un jour × une tranche d'une heure.
- **Volume** : 1 078 801 lignes, 12 colonnes.
- **Période** : 1995-01-01 → 2019-02-28.
- **Périmètre** : 36 codes de chaînes TV, 21 radios.
- **Heures couvertes** : de 5 h à 23 h (tranches `hour` de 5 à 23).
- **Valeurs manquantes** : seule `school_holiday_zones` en contient (58,96 %, jours hors vacances
  scolaires). Toutes les autres colonnes sont complètes.

### Colonnes

| Colonne                | Type DuckDB | Sens |
|------------------------|-------------|------|
| `media_type`           | VARCHAR     | Type de média : `tv` ou `radio`. |
| `channel_code`         | VARCHAR     | Code court de la chaîne (ex. `CHE`). Clé d'identification de la chaîne. |
| `channel_name`         | VARCHAR     | Nom lisible de la chaîne (ex. `Chérie FM`). |
| `is_public_channel`    | BOOLEAN     | `true` si la chaîne relève du service public. |
| `date`                 | DATE        | Jour de diffusion. |
| `week_day`             | VARCHAR     | Jour de la semaine, en anglais (`Monday` … `Sunday`). |
| `school_holiday_zones` | VARCHAR     | Zones scolaires (A, B, C) en vacances ce jour-là, concaténées : `A`, `AB`, `ABC`, `AC`, `B`, `BC`, `C`. `NULL` hors vacances. |
| `civil_holyday`        | BOOLEAN     | `true` si le jour est férié (orthographe d'origine conservée). |
| `hour`                 | BIGINT      | Début de la tranche horaire (5 = 5 h–6 h, … 23 = 23 h–minuit). |
| `male_duration`        | DOUBLE      | Temps de parole des hommes dans la tranche, en secondes. |
| `female_duration`      | DOUBLE      | Temps de parole des femmes dans la tranche, en secondes. |
| `music_duration`       | DOUBLE      | Temps de musique dans la tranche, en secondes. |

Les trois durées sont en secondes ; leur somme ne dépasse pas 3 600 s par tranche (le reste
correspond à ce qui n'est ni parole détectée ni musique). L'indicateur principal du tableau de bord
est la part de parole féminine : `female_duration / (male_duration + female_duration)`.
