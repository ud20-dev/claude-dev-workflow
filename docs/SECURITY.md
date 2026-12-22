# SECURITY
> Problèmes de sécurité identifiés — à corriger un par un.
> Cocher chaque item une fois résolu.
> Ne jamais supprimer une entrée — mettre [x] et noter la date.

---

## Template
```
### [ ] S[N] — [Titre]
- Couche : Frontend / Backend / Les deux
- Fichiers concernés : `[chemin/fichier]`
- Risque : [description du risque et impact]
- Difficulté : ⭐ à ⭐⭐⭐⭐⭐
- Fix : [description de la correction à appliquer]
```

---

## Dépendances
> Le hook de début de session (`.claude/scripts/check-deps.mjs`) signale les failles connues. Quoi en faire :

1. Le dire à l'utilisateur en une ligne, avant toute autre tâche.
2. Prendre la **plus petite version** qui corrige. Jamais de montée forcée (`npm audit fix --force` et équivalents) : elle change de version majeure sans prévenir.
3. Deux paquets liés (un framework et son adaptateur d'hébergement) montent ensemble, dans leur propre commit.
4. Refaire le fichier de verrouillage avec la version de l'outil qu'utilise l'hébergeur : une version plus récente en local peut écrire un fichier refusé en ligne.
5. Types, tests **et** construction complète avant de dire que c'est corrigé.
6. Une faille du langage lui-même (Go, Node, Python) se corrige partout où sa version est écrite : fichier du projet, image Docker, intégration continue.

**Pas de correction, ou sans effet ici** : l'écrire ci-dessous, une ligne par faille, avec son identifiant. Le contrôle ne la signale plus.
Format : `- Accepté : [identifiant] ([paquet]), [pourquoi ça ne nous touche pas], revoir le JJ/MM/AAAA`

<!-- SENTINEL: nouvelle faille acceptée ICI, juste en dessous de cette ligne -->

---

## Terminé

*(aucun pour l'instant)*

---

## En attente

*(à remplir après un audit de sécurité)*

---

## Supprimés

*(entrées abandonnées avec justification)*
