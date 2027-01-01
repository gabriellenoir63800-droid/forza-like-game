# Forza-like 3D Driving Game

Jeu de conduite 3D open world inspiré de Forza Horizon, construit avec **Three.js** et **Vite**.

## Fonctionnalités

### Monde ouvert
- **Terrain procédural** : bruit de Perlin / fBm / ridged noise pour les reliefs, collines et montagne
- **Carte de relief** : heightmap de 256×256 avec interpolation bilinéaire
- **Ville** : 30+ bâtiments avec façades vitréés et lampadaires
- **Campagne** : 900 arbres en instanciation GPU, rochers
- **Routes de montagne** : route sinueuse carvée dans le terrain avec marquage routier
- **Rivière** : trace courbe avec eau reflective (roughness faible, env map)

### Véhicule — Alpine
- Modèle 3D procédural style Alpine A110 (peinture métallisée clearcoat, vitres, jantes, double bande)
- Physique de conduite arcade : accélération, frein, marche arrière, direction asymptotique, drift au frein à main
- Suspendu visuel : roulis dans les virages, tangage à l'accélération/freinage
- **Phares** avec SpotLight + cônes de **lumière volumétrique** factices (touche `L`)
- **Particules** de poussière hors route et de fumée en drift

### Rendu graphique
- **Ciel HDRI procédural** : dôme shader (gradient + soleil + halo), nuages, **environment map** PMREM pour les réflexions
- **Ombres douces** : PCFSoftShadowMap 4096²
- **Réflexions** : env map sur carrosserie, vitres et eau (réflexion planar-like via env map)
- **Post-processing** :
  - **Flou de mouvement** proportionnel à la vitesse
  - **Bloom** (phares, néons, checkpoints)
  - **Étalonnage** : contrast, saturation, vignettage, grain filmique
  - Tone mapping **ACES Filmic** (HDR)
- Fog exponentielle

### Modes de jeu
- **Conduite libre** : exploration open world
- **Mode défi** : circuit de 10 checkpoints chronométrés avec record personnel (meilleur temps sauvegardé en session)

### Commandes
| Touche | Action |
|--------|--------|
| `Z` / `W` / `↑` | Accélérer |
| `S` / `↓` | Frein / marche arrière |
| `A` `D` / `←` `→` | Direction |
| `Espace` | Frein à main (drift) |
| `C` | Changer de caméra (poursuite / capot / cinématique) |
| `L` | Phares |
| `1` | Mode conduite libre |
| `2` | Mode défi |

## Développement

```bash
npm install
npm run dev      # serveur de développement (http://localhost:5173)
npm run build    # build de production dans dist/
npm run preview  # prévisualiser le build
```

## Déploiement

Build statique compatible **GitHub Pages** (`base: './'` dans `vite.config.js`) :

```bash
npm run build
# publier le contenu de dist/ sur GitHub Pages
```
