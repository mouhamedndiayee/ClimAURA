# Carte climatique Kaolack — directives QGIS + qgis2web

## Fichier fourni
- `data/geo/communes_climat.geojson`
  - Géométries des communes (région de Kaolack)
  - Attributs déjà joints :
    - `NOM_COM`, `DEPT`, `REG`
    - `tmean` — température moyenne (°C)
    - `precip_mean` — pluie moyenne (mm/an)
    - `heat_days` — jours de chaleur extrême / an
    - `dry_days` — jours secs / an
    - `clim_id`, `clim_name`, `years`

## Étapes QGIS (3.28+)

1. **Projet**
   - Nouveau projet, SCR : EPSG:4326 ou EPSG:3857

2. **Charger la couche**
   - Couche → Ajouter une couche → Vecteur
   - Sélectionner `communes_climat.geojson`

3. **Symbologie (choroplèthe)**
   - Propriétés → Symbologie → **Gradué**
   - Colonne : `precip_mean` (ou `tmean`, `heat_days`, `dry_days`)
   - Mode : **Quantile** (5 classes)
   - Palette : Bleus (pluie) / Rouges (T° / chaleur) / Verts (jours secs)
   - Contour : gris foncé, épaisseur 0,3 mm
   - Étiquettes : champ `NOM_COM`, petite police, tampon blanc

4. **Fond de carte**
   - Installer le plugin **QuickMapServices**
   - OSM → OSM Standard, ou **OSM France** si disponible
   - (Alternative : XYZ tiles `https://{a-c}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png`)

5. **Mise en page (optionnel)**
   - Légende, titre « Climat — communes de Kaolack », nord, échelle

6. **Export qgis2web**
   - Plugin **qgis2web**
   - Export → Leaflet (recommandé) ou OpenLayers
   - Cocher : popup sur les champs indicateurs, légende, mesure, geolocate si besoin
   - **Restrict to extent** : décocher si vous voulez naviguer hors de la région
   - Exporter dans un dossier (ex. `Carte_Climat_Kaolack/`)

7. **Intégration plateforme ARD**
   - Héberger le dossier exporté comme les webmaps SamaGIS
   - Ou lier depuis le dashboard : bouton « Ouvrir la carte » → URL de l’export

## Variantes utiles
- Dupliquer la couche 4 fois (une par indicateur) et regrouper en **groupes de couches** dans qgis2web
- Joindre un CSV carbone (`clim_id`) si vous exportez stock / VSC par commune

## Contrôle qualité
- 41 communes doivent s’afficher
- Vérifier 2–3 libellés (Guinguinéo, Nioro du Rip, Kaolack)
- Popup : T°, pluie, chaleur, jours secs
