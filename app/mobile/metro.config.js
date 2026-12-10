// Configuration Metro : modèles GLB embarqués et three.js en version WebGPU.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Les modèles 3D du navire et de la fac sont des ressources (require('…glb')).
config.resolver.assetExts.push('glb');

// three.js : toute importation de « three » (y compris depuis GLTFLoader)
// pointe vers la version WebGPU, pour n'avoir qu'une seule copie de la
// bibliothèque (react-native-webgpu, intégration three.js).
const dossierThree = path.join(__dirname, 'node_modules', 'three');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three' || moduleName === 'three/webgpu') {
    return { filePath: path.resolve(dossierThree, 'build/three.webgpu.js'), type: 'sourceFile' };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
