# Allumer la lecture d'Instagram

Meta a une API officielle, « Business Discovery », qui lit les posts publics des comptes pro (clubs, orgas). C'est gratuit, sans aspirer Instagram. Il faut un compte Insta pro à toi.

**Fais d'abord le test (étapes 1 à 5).** La doc de Meta ne dit pas clairement si une appli non validée a le droit de lire les comptes des autres. Si le test échoue, inutile d'aller plus loin : l'onglet Insta garde la liste des comptes à ouvrir.

1. Insta, Paramètres, Type de compte et outils : passe en compte professionnel (Créateur suffit).
2. Crée une Page Facebook vide et relie-la à ce compte Insta (Paramètres de la Page, Comptes liés).
3. Sur https://developers.facebook.com, crée une appli (usage professionnel) et ajoute le produit Instagram, version « Facebook Login ».
4. Ouvre https://developers.facebook.com/tools/explorer, choisis ton appli, coche `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`, `pages_show_list`, puis « Generate Access Token ».
5. Lance ces deux requêtes dans l'explorateur :
   - `me/accounts?fields=instagram_business_account` : note le numéro `id` dans `instagram_business_account`.
   - `NUMERO?fields=business_discovery.username(dystopiafestival){username,media.limit(3){caption,permalink,timestamp}}`
   - Tu vois des posts : c'est bon. Tu vois une erreur de permission : stop, dis-le à Claude.
6. Dans https://developers.facebook.com/tools/debug/accesstoken, colle le jeton puis « Extend Access Token » : il dure 60 jours.
7. Dans ce dépôt, Settings, Secrets and variables, Actions, ajoute deux secrets :
   - `IG_TOKEN` : le jeton
   - `IG_USER_ID` : le numéro de l'étape 5
8. Onglet Actions, « Collecte et mise en ligne », Run workflow.

Quand le jeton expire, l'onglet Insta affiche « Lecture en panne » : refais les étapes 4, 6 et 7.

Un post devient une soirée seulement s'il annonce une seule date à venir, écrite en clair. Les posts à plusieurs dates (tournées, agendas) sont ignorés pour ne rien inventer. Ne colle jamais le jeton dans un fichier ou dans une discussion.
