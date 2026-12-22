# FEEDBACK — BACKEND
> Réflexes IA à corriger côté serveur/API/base de données — patterns de comportement observés et corrigés.
> Différent de ERRORS.md (même dossier) : pas un bug ponctuel dans le code, un réflexe à éviter chez l'IA elle-même.
> Lire avant toute tâche backend où un réflexe connu risque de se reproduire.
> Ne jamais supprimer une entrée existante.
> La plus récente en haut — sous les entrées `Date : —` s'il y en a, voir note plus bas.
> Format d'ajout : "Ajoute dans backend/FEEDBACK.md — [pattern]"

---

## Template
> Copier ce template pour chaque nouveau réflexe identifié.

```
### [Nom court du pattern]
- Date : JJ/MM/AAAA
- Contexte : [ce qui a été demandé]
- Réflexe observé : [ce que l'IA a fait au lieu de la bonne approche]
- Pourquoi c'est un problème : [conséquence concrète]
- Correction attendue : [ce qu'il faut faire à la place]
```

---

## Patterns identifiés
> Les entrées avec `Date : —` (connaissances génériques) restent groupées en bas ; une nouvelle entrée datée s'ajoute au-dessus d'elles, la plus récente en tête.

<!-- SENTINEL: nouveau pattern daté ICI, juste en dessous de cette ligne — au-dessus des entrées `Date : —`, jamais en bas du fichier -->

### Regarder un secret pour vérifier qu'il existe
- Date : —
- Contexte : une variable d'environnement semble absente ou fausse
- Réflexe observé : afficher le `.env`, ou seulement la longueur ou les premiers caractères de la valeur
- Pourquoi c'est un problème : la sortie reste dans la conversation et les journaux. Quelques caractères suffisent souvent à identifier un compte
- Correction attendue : tester ce que la variable permet (le service répond-il ?), lister les **noms** des variables, ou demander à l'utilisateur. Jamais la valeur, même en partie

### Conseiller de supprimer une variable ou une ressource de production
- Date : —
- Contexte : une variable paraît inutile, un service paraît abandonné
- Réflexe observé : conclure par raisonnement général sur l'outil, sans chercher où elle est lue
- Pourquoi c'est un problème : elle peut être lue au moment de la construction, par un autre service ou une autre branche. La panne arrive au déploiement suivant, loin de sa cause
- Correction attendue : prouver qu'elle n'est lue nulle part (code, configuration, image, autre dépôt), dire ce qui a été vérifié, et laisser l'utilisateur supprimer

### Ancienne porte laissée ouverte après une nouvelle règle
- Date : —
- Contexte : une règle change (qui a le droit, avec quel code, dans quel ordre) et une nouvelle route l'applique
- Réflexe observé : l'interface passe sur la nouvelle route, l'ancienne reste et accepte toujours l'ancienne méthode
- Pourquoi c'est un problème : la règle se contourne en appelant l'ancienne route. Rien ne le montre à l'écran
- Correction attendue : lister toutes les routes qui font la même chose, fermer ou restreindre l'ancienne dans le même commit, avec un test qui prouve qu'elle refuse

### Valeurs au hasard trop peu nombreuses dans les tests
- Date : —
- Contexte : code ou numéro unique fabriqué par un test
- Réflexe observé : prendre l'heure modulo un petit nombre
- Pourquoi c'est un problème : le test échoue une fois sur dix, on le relance, et on finit par ne plus croire un vrai échec
- Correction attendue : une valeur vraiment unique (UUID, microsecondes entières), et lancer le test plusieurs fois de suite avant de le garder
