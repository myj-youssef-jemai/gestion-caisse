// Contenu de la page « Guide d'utilisation » : une vidéo et un résumé écrit par chapitre.
// Les vidéos et leurs images d'aperçu sont dans public/guide/ (chapitre-NN.mp4 / chapitre-NN.jpg),
// générées par les scripts de demo/scripts/ puis compressées pour le web.

export type GuideChapter = {
  id: number;
  title: string;
  /** Durée de la vidéo, en secondes. */
  duration: number;
  intro: string;
  steps: string[];
  /** Points d'attention, affichés dans un encadré. */
  warnings?: string[];
  remember: string[];
};

export const guideVideo = (id: number) => `/guide/chapitre-${String(id).padStart(2, "0")}.mp4`;
export const guidePoster = (id: number) => `/guide/chapitre-${String(id).padStart(2, "0")}.jpg`;

export const GUIDE: GuideChapter[] = [
  {
    id: 1,
    title: "Bienvenue",
    duration: 50,
    intro:
      "Cette application sert à noter l'argent que vous dépensez (courses, pharmacie, factures…) et l'argent que vous recevez (pension, aides…). Elle fait ensuite les calculs à votre place.",
    steps: [
      "Elle vous dit combien vous avez dépensé sur une période, par exemple ce mois-ci.",
      "Elle vous montre dans quoi part votre argent, catégorie par catégorie.",
      "Elle calcule combien il vous reste : l'argent reçu moins l'argent dépensé.",
    ],
    remember: [
      "Prenez votre temps : chaque vidéo peut être mise en pause et revue autant de fois que nécessaire.",
      "Les chapitres sont indépendants : vous pouvez regarder seulement celui dont vous avez besoin.",
    ],
  },
  {
    id: 2,
    title: "Se connecter et se déconnecter",
    duration: 145,
    intro: "Au démarrage, l'application vous demande de vous identifier. C'est ce qui protège vos informations.",
    steps: [
      "Appuyez dans la case « Identifiant » et tapez votre identifiant.",
      "Appuyez dans la case « Mot de passe » et tapez votre mot de passe. Les lettres s'affichent sous forme de points : c'est normal, personne ne peut les lire.",
      "Appuyez sur le bouton noir « Se connecter ». Un écran vous souhaite la bienvenue avec votre identifiant, puis vous arrivez sur la page des statistiques.",
      "En cas d'erreur, le message « Identifiant ou mot de passe incorrect » s'affiche. Votre identifiant est conservé : retapez simplement votre mot de passe, et appuyez de nouveau sur « Se connecter ».",
      "Pour quitter l'application, appuyez sur le petit bouton en bas à gauche : une flèche qui sort d'un carré. Vous revenez à la page de connexion.",
    ],
    warnings: ["L'identifiant tient compte des majuscules : tapez-le exactement comme on vous l'a donné."],
    remember: [
      "Identifiant, mot de passe, puis « Se connecter ».",
      "En cas d'erreur, on recommence tranquillement.",
      "Pour quitter : la flèche en bas à gauche.",
    ],
  },
  {
    id: 3,
    title: "Se repérer dans l'application",
    duration: 139,
    intro:
      "L'écran est partagé en deux : à gauche une colonne pour se déplacer, à droite le contenu de la rubrique ouverte.",
    steps: [
      "Tout en haut de la colonne de gauche : le « Solde global ». C'est tout l'argent reçu moins tout l'argent dépensé, depuis le début.",
      "En dessous, cinq rubriques : « Statistiques » (les résultats en images), « Catégories » (les familles de dépenses), « Transactions » (la liste de vos dépenses), « Revenus » (l'argent reçu) et « Guide d'utilisation » (ces vidéos et leurs résumés).",
      "Appuyez sur le nom d'une rubrique pour l'ouvrir. La rubrique ouverte est surlignée en gris.",
      "Tout en bas à gauche, trois petits boutons : la clé pour changer le mot de passe, la lune pour passer en couleurs sombres (plus reposantes le soir), et la flèche pour se déconnecter.",
      "Pour revenir aux couleurs claires, appuyez de nouveau sur le bouton de la lune (devenue un soleil).",
    ],
    remember: [
      "La colonne de gauche permet de changer de rubrique.",
      "Le solde global est affiché tout en haut.",
      "La rubrique ouverte est surlignée en gris.",
    ],
  },
  {
    id: 4,
    title: "Les catégories",
    duration: 258,
    intro:
      "Une catégorie est une famille de dépenses : les courses, la pharmacie, l'électricité… Chacune a une pastille de couleur pour la reconnaître d'un coup d'œil.",
    steps: [
      "Le tableau est volontairement simple : le nom de chaque catégorie, un interrupteur qui indique si elle est active, et deux petits boutons pour la modifier ou la supprimer.",
      "Pour créer une catégorie : appuyez sur le bouton noir « + » en haut à droite, tapez son nom, choisissez une couleur dans le grand rectangle (la barre de droite l'éclaircit ou la fonce), puis appuyez sur « Créer ».",
      "Pour modifier une catégorie : appuyez sur le petit crayon au bout de sa ligne, faites la correction, puis appuyez sur « Enregistrer ».",
      "L'interrupteur vert indique qu'une catégorie est active : elle vous est proposée quand vous notez une dépense. Appuyez dessus pour la désactiver : elle devient grise et passe en fin de liste, mais ses anciennes dépenses sont conservées.",
      "Les boutons « Toutes », « Actives » et « Inactives », en haut à droite du tableau, choisissent quelles catégories afficher. Pour réactiver une catégorie, appuyez de nouveau sur son interrupteur.",
      "La corbeille supprime une catégorie. Si elle contient des dépenses, la suppression est refusée et l'application propose de la désactiver à la place.",
      "Pour retrouver une catégorie, tapez quelques lettres dans la case de recherche (par exemple « pha » pour Pharmacie). Effacez la recherche pour tout revoir.",
    ],
    warnings: ["Une catégorie qui contient des dépenses ne peut pas être supprimée : désactivez-la plutôt."],
    remember: [
      "Le bouton + crée une catégorie.",
      "Le crayon modifie, l'interrupteur active ou désactive.",
      "La corbeille supprime une catégorie sans dépenses.",
    ],
  },
  {
    id: 5,
    title: "Ajouter une dépense",
    duration: 169,
    intro: "C'est le geste le plus fréquent : noter une dépense juste après un achat.",
    steps: [
      "Ouvrez la rubrique « Transactions ». Elle s'ouvre toujours sur les dépenses du jour (le bouton « Aujourd'hui » est sélectionné).",
      "Appuyez sur le bouton noir « + » en haut à droite.",
      "Appuyez dans la case « Catégorie » : la liste s'ouvre. Faites-la défiler, ou tapez les premières lettres (par exemple « pha »), puis appuyez sur la bonne catégorie.",
      "La case « Date » contient déjà la date du jour. Changez-la seulement si l'achat date d'un autre jour.",
      "Dans la case « Montant », tapez le prix en séparant les dinars des millimes par une virgule : 32,500 pour trente-deux dinars cinq cents.",
      "Sous la case, l'application écrit le montant tel qu'elle l'a compris. Vérifiez-le avant de valider.",
      "Appuyez sur « Ajouter ». La fenêtre se ferme, un message confirme l'enregistrement et la dépense apparaît en haut de la liste. Le total, en haut à droite du tableau, est mis à jour.",
    ],
    warnings: [
      "Après la virgule, trois chiffres au maximum (les millimes). Si vous en tapez plus, un message rouge vous prévient : effacez le chiffre en trop.",
    ],
    remember: [
      "Transactions, puis le bouton +.",
      "Catégorie, date, montant.",
      "Vérifiez le montant affiché sous la case, puis « Ajouter ».",
    ],
  },
  {
    id: 6,
    title: "Retrouver une dépense",
    duration: 166,
    intro: "Avec le temps, la liste s'allonge. Plusieurs outils permettent de n'afficher que ce que vous cherchez.",
    steps: [
      "Quand vous ouvrez « Transactions », seules les dépenses du jour s'affichent : le bouton « Aujourd'hui » est sélectionné.",
      "Les boutons « Semaine », « Mois » et « Année » choisissent une autre période, et « Tout » affiche toutes vos dépenses depuis le début. Le total du tableau ne compte que la période choisie.",
      "Pour des dates précises, remplissez les deux cases de dates à gauche : la date de début, puis la date de fin.",
      "Pour une seule catégorie, appuyez dans la case « Catégorie » et choisissez-la (par exemple Courses). Vous voyez alors vos courses de la période et leur total.",
      "La petite flèche ronde efface d'un coup la période et la catégorie, et réaffiche toutes vos dépenses.",
      "En bas du tableau : le nombre de dépenses et des flèches pour changer de page. La flèche simple passe à la page suivante (ou précédente), la double flèche va directement à la première ou à la dernière page.",
      "La petite case en bas permet d'afficher plus de lignes à la fois : 5, 10, 20 ou 50.",
      "La prochaine fois que vous ouvrirez « Transactions », la liste affichera de nouveau les dépenses du jour.",
    ],
    remember: [
      "La liste s'ouvre sur les dépenses du jour.",
      "Semaine, Mois, Année ou Tout changent la période.",
      "La flèche ronde efface tous les filtres.",
    ],
  },
  {
    id: 7,
    title: "Corriger ou supprimer une dépense",
    duration: 116,
    intro:
      "Une erreur de saisie se corrige facilement. Au bout de chaque ligne : un crayon pour modifier, une corbeille pour supprimer.",
    steps: [
      "Pour corriger : appuyez sur le crayon de la ligne. La même fenêtre que pour l'ajout s'ouvre, déjà remplie.",
      "Effacez la valeur fausse (par exemple l'ancien montant), tapez la bonne, puis appuyez sur « Enregistrer ». La ligne est mise à jour.",
      "Pour supprimer : appuyez sur la corbeille de la ligne. L'application vous demande de confirmer.",
      "Si vous êtes sûre, appuyez sur le bouton rouge « Supprimer ». Sinon, appuyez sur « Annuler » : rien n'est changé.",
    ],
    warnings: ["Une dépense supprimée ne peut pas être récupérée. En cas de doute, appuyez sur « Annuler »."],
    remember: [
      "Le crayon corrige une dépense.",
      "La corbeille la supprime, après confirmation.",
      "Une suppression est définitive.",
    ],
  },
  {
    id: 8,
    title: "Les revenus",
    duration: 112,
    intro:
      "Les revenus, c'est l'argent que vous recevez : pension de retraite, aide, cadeau… Ils fonctionnent comme les dépenses.",
    steps: [
      "Ouvrez la rubrique « Revenus ». Comme pour les dépenses, la liste s'ouvre sur la journée d'aujourd'hui ; le bouton « Tout » affiche tous vos revenus.",
      "Appuyez sur le bouton « + » en haut à droite.",
      "La date du jour est déjà remplie. Tapez le montant reçu : inutile de taper les zéros, « 150 » suffit pour cent cinquante dinars.",
      "La case « Note » est facultative. Elle sert à vous rappeler d'où vient l'argent, par exemple « Cadeau de ma fille ».",
      "Appuyez sur « Ajouter ». Le revenu apparaît dans la liste, avec sa note.",
      "Le crayon, la corbeille et les boutons de période fonctionnent comme pour les dépenses.",
    ],
    remember: [
      "Le bouton + note un revenu.",
      "La note est facultative.",
      "Crayon et corbeille, comme pour les dépenses.",
    ],
  },
  {
    id: 9,
    title: "Les statistiques",
    duration: 168,
    intro:
      "La page « Statistiques » résume votre situation en chiffres et en images. Par défaut, elle montre le mois en cours.",
    steps: [
      "En haut, choisissez la période comme pour les dépenses (Aujourd'hui, Semaine, Mois, Année).",
      "Les quatre cartes du haut donnent l'essentiel : « Revenus » (argent reçu), « Dépenses » (argent dépensé), « Résultat » (la différence : s'il est positif, vous avez reçu plus que dépensé) et « Solde global » (depuis le début).",
      "Sous chaque chiffre, une petite ligne indique si c'est plus ou moins que la période précédente.",
      "La courbe montre le résultat jour après jour. La ligne en pointillés, le résultat cumulé, montre où en est votre budget depuis le début de la période : si elle monte, tout va bien.",
      "Les barres comparent vos revenus (en bleu) et vos dépenses (en orange).",
      "Le cercle montre dans quoi part votre argent : chaque couleur est une catégorie, et plus la part est grande, plus vous y avez dépensé. La liste en dessous donne le pourcentage et le montant de chaque catégorie.",
      "Passez la souris sur un graphique pour voir les chiffres en détail.",
      "Appuyez sur un nom de la légende pour le cacher (par exemple le loyer, pour mieux voir les autres catégories). Appuyez de nouveau pour le faire réapparaître.",
    ],
    remember: [
      "Choisissez la période en haut.",
      "Les quatre cartes donnent l'essentiel.",
      "Passez la souris sur un graphique pour voir le détail.",
    ],
  },
  {
    id: 10,
    title: "Exporter vers Excel",
    duration: 74,
    intro: "Vous pouvez enregistrer vos dépenses dans un fichier Excel, pour les montrer à un proche ou les imprimer.",
    steps: [
      "Choisissez d'abord la période avec les boutons du haut (par exemple « Mois ») : seules les dépenses de cette période seront exportées. Par défaut, ce sont celles du jour ; « Tout » exporte toutes vos dépenses.",
      "Appuyez sur le bouton « Exporter », en haut.",
      "Le fichier est enregistré sur votre ordinateur, dans le dossier « Téléchargements ». Ouvrez-le avec Excel pour le consulter ou l'imprimer.",
      "Les rubriques « Catégories » et « Revenus » ont aussi leur bouton « Exporter », qui fonctionne de la même façon.",
    ],
    remember: [
      "Choisissez d'abord la période.",
      "Appuyez sur « Exporter ».",
      "Le fichier arrive dans « Téléchargements ».",
    ],
  },
  {
    id: 11,
    title: "Importer un fichier Excel",
    duration: 183,
    intro:
      "Si vous avez déjà noté des dépenses dans un tableau Excel, vous pouvez les ajouter toutes d'un coup : c'est l'importation.",
    steps: [
      "Dans « Transactions », appuyez sur le bouton « Importer », en haut.",
      "Le plus simple est de partir du modèle : appuyez sur « Télécharger le modèle ». Il contient trois colonnes (date, catégorie, montant). Remplissez une ligne par dépense, puis enregistrez le fichier.",
      "Appuyez dans le grand cadre « Choisir un fichier », puis sélectionnez votre fichier sur l'ordinateur.",
      "Si les colonnes de votre fichier ont d'autres noms que le modèle, l'application vous demande à quoi correspond chaque colonne. Elle fait déjà des propositions : vérifiez-les, puis appuyez sur « Appliquer ».",
      "Un aperçu s'affiche. Rien n'est encore enregistré : prenez le temps de tout vérifier.",
      "Si une ligne utilise une catégorie inconnue (par exemple « Boulangerie »), choisissez dans la case la catégorie à utiliser à la place (par exemple « Courses »), puis appuyez sur « Appliquer l'association ».",
      "Quand toutes les lignes sont prêtes, appuyez sur « Importer », en bas à droite. Les dépenses sont ajoutées à votre liste.",
      "Si elles datent des jours précédents, elles n'apparaissent pas dans la liste du jour : appuyez sur « Mois » (ou « Tout ») pour les voir.",
    ],
    remember: [
      "Partez du modèle Excel.",
      "Choisissez le fichier, puis vérifiez l'aperçu.",
      "Rien n'est enregistré avant « Importer ».",
    ],
  },
  {
    id: 12,
    title: "Changer son mot de passe",
    duration: 85,
    intro: "Vous pouvez changer votre mot de passe à tout moment, par exemple si vous pensez que quelqu'un le connaît.",
    steps: [
      "Appuyez sur la petite clé, en bas à gauche.",
      "Dans la première case, tapez votre mot de passe actuel.",
      "Dans la deuxième case, tapez le nouveau mot de passe : au moins 8 caractères, avec au moins une lettre et un chiffre.",
      "Dans la dernière case, tapez-le une deuxième fois, pour éviter les fautes de frappe.",
      "Appuyez sur « Enregistrer ». Un message confirme le changement.",
    ],
    warnings: [
      "Notez le nouveau mot de passe dans un endroit sûr : c'est lui qu'il faudra taper à la prochaine connexion.",
    ],
    remember: [
      "La clé, en bas à gauche.",
      "Au moins 8 caractères, une lettre et un chiffre.",
      "Notez-le dans un endroit sûr.",
    ],
  },
  {
    id: 13,
    title: "Sur un téléphone",
    duration: 110,
    intro: "L'application fonctionne aussi sur un téléphone : l'affichage s'adapte à la petite taille de l'écran.",
    steps: [
      "Les rubriques sont dans une barre tout en bas de l'écran. La rubrique ouverte affiche son nom.",
      "Pour noter une dépense, appuyez sur l'icône des deux flèches (Transactions).",
      "Le bouton « + » est en haut, à côté des boutons « Importer » et « Exporter ». La fenêtre qui s'ouvre est la même que sur l'ordinateur : catégorie, date, montant, puis « Ajouter ».",
      "Comme sur l'ordinateur, la liste montre les dépenses du jour. Chaque dépense tient sur une ligne : la catégorie, la date en dessous, et le montant à droite.",
      "Pour revenir aux statistiques, appuyez sur la première icône de la barre du bas.",
    ],
    remember: ["La barre du bas remplace la colonne de gauche.", "Les gestes sont les mêmes que sur ordinateur."],
  },
  {
    id: 14,
    title: "Ce qu'il faut retenir",
    duration: 68,
    intro: "Les cinq gestes essentiels, à garder sous la main.",
    steps: [
      "Pour noter une dépense : « Transactions », puis le bouton « + ».",
      "Vérifiez toujours le montant affiché sous la case avant d'appuyer sur « Ajouter ».",
      "Pour corriger : le crayon. Pour supprimer : la corbeille.",
      "La page « Statistiques » vous montre où part votre argent.",
      "Pour quitter : la flèche, en bas à gauche.",
    ],
    remember: [
      "Si quelque chose ne fonctionne pas, ou si vous avez oublié votre mot de passe, appelez la personne qui a installé l'application pour vous.",
    ],
  },
];
