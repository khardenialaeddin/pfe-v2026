# Guide pour activer le Live Reload

## Problème courant
Si les changements ne s'affichent pas automatiquement dans le navigateur, suivez ces étapes :

## ✅ Solution étape par étape

### 1. Arrêtez complètement le serveur actuel
- Dans le terminal où `ng serve` tourne, appuyez sur `Ctrl+C`
- Attendez que le processus se termine complètement

### 2. Vérifiez que vous êtes dans le bon dossier
```bash
cd "c:\Users\yessi\OneDrive\Desktop\DEVPFE26\Angular\gestionSurveillance"
```

### 3. Démarrez le serveur avec la bonne commande
```bash
npm start
```

OU pour forcer le polling (recommandé pour OneDrive) :
```bash
npm run start:watch
```

### 4. Vérifiez dans le terminal
Vous devriez voir des messages comme :
```
✔ Browser application bundle generation complete.
✔ Initial chunk files generation complete.
```

### 5. Ouvrez le navigateur
- Allez sur `http://localhost:4200`
- **NE PAS** ouvrir directement le fichier HTML dans l'explorateur Windows

### 6. Testez le live reload
1. Modifiez un fichier (ex: `page-login.css`)
2. Sauvegardez (Ctrl+S)
3. Regardez le terminal - vous devriez voir une recompilation
4. Le navigateur devrait se recharger automatiquement

## 🔍 Diagnostic si ça ne fonctionne toujours pas

### Vérification 1 : Le serveur est-il bien démarré ?
Dans le terminal, vous devriez voir :
```
Application bundle generation complete. Initial chunk files | names: main
Local: http://localhost:4200/
```

### Vérification 2 : Utilisez-vous la bonne URL ?
- ✅ BON : `http://localhost:4200`
- ❌ MAUVAIS : `file:///C:/Users/.../page-login.html`

### Vérification 3 : Vérifiez la console du navigateur
- Appuyez sur F12
- Allez dans l'onglet "Console"
- Vérifiez s'il y a des erreurs

### Vérification 4 : Vérifiez le terminal
- Regardez s'il y a des erreurs de compilation
- Vérifiez que les fichiers sont bien surveillés

### Vérification 5 : Problème OneDrive
Si votre projet est dans OneDrive, cela peut causer des problèmes. Solutions :
- Augmentez le polling : `ng serve --poll=5000`
- Ou déplacez le projet hors de OneDrive

## 🛠️ Commandes alternatives

Si `npm start` ne fonctionne pas, essayez directement :
```bash
ng serve --configuration development --poll=3000
```

Pour voir toutes les options disponibles :
```bash
ng serve --help
```

## ⚠️ Points importants

1. **Toujours utiliser `ng serve`** - Ne jamais ouvrir les fichiers HTML directement
2. **Sauvegarder les fichiers** - Le live reload ne fonctionne que si vous sauvegardez (Ctrl+S)
3. **Vérifier le terminal** - Les erreurs de compilation empêchent le live reload
4. **OneDrive peut causer des problèmes** - Le polling est augmenté à 3000ms pour compenser
