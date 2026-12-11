# Rinnai

Les chauffe-eau Rinnai Wi-Fi dans Gladys : température de l'eau, consigne, état et recirculation.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Rinnai** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et saisissez l'e-mail et le mot de passe de votre compte **Rinnai Control-R**, l'unité dans laquelle votre chauffe-eau indique les températures (Fahrenheit par défaut), la durée d'une recirculation et l'intervalle de rafraîchissement. Le bouton **Tester la connexion** vérifie le compte.

Les chauffe-eau sont atteints par le **cloud Rinnai** : le module Wi-Fi n'a pas d'API locale, il n'y a donc pas de connexion locale et Gladys doit avoir accès à Internet. Le mot de passe n'est envoyé qu'à Rinnai.

## Utilisation

Ouvrez l'onglet **Découverte** de l'intégration et ajoutez vos chauffe-eau. Chacun a : l'alimentation (marche/arrêt), la consigne, la température de l'eau, l'état du brûleur (chauffe) et la recirculation (marche/arrêt, pour la durée configurée).

## Scènes et tableaux de bord

- **Déclencheur** : _Erreur du chauffe-eau détectée_, filtrable par chauffe-eau. Variables : code d'erreur et nom du chauffe-eau.
- **Actions** : _Lancer la recirculation_ (durée facultative), _Arrêter la recirculation_, _Régler la consigne_ (dans l'unité du chauffe-eau), _Rafraîchir un chauffe-eau_ (renvoie la température de l'eau).
- **Widget** _Chauffe-eau_ : choisissez un chauffe-eau dans les réglages du widget pour afficher la température de l'eau, la consigne, l'alimentation, le brûleur et la recirculation, avec des boutons pour lancer ou arrêter la recirculation.

## Limites

L'intégration suit l'API cloud utilisée par l'intégration Rinnai de Home Assistant, que Rinnai ne documente pas : un changement de leur côté peut la casser. Les températures sont publiées dans l'unité choisie dans la configuration.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-rinnai/issues).
