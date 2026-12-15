import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  MToonMaterialLoaderPlugin,
  VRMLoaderPlugin,
  type VRM,
} from '@pixiv/three-vrm';
import { MToonNodeMaterial } from '@pixiv/three-vrm/nodes';
import {
  VRMAnimationLoaderPlugin,
  type VRMAnimation,
} from '@pixiv/three-vrm-animation';

/**
 * 加载标准 VRM 1.0 模型（WebGPU / MToonNodeMaterial 版）。
 *
 * 关键：three 的 WebGPURenderer 需要 NodeMaterial，因此把 `MToonMaterialLoaderPlugin`
 * 的 `materialType` 指定为 `MToonNodeMaterial`（要求 three r174+），再传给 `VRMLoaderPlugin`。
 *
 * @param url .vrm 模型的 URL
 * @returns 解析后的 VRM 实例（scene / humanoid / expression / springBoneManager 等）
 */
export async function loadVRM(url: string): Promise<VRM> {
  const loader = new GLTFLoader();
  loader.register((parser) => {
    const mtoonMaterialPlugin = new MToonMaterialLoaderPlugin(parser, {
      materialType: MToonNodeMaterial,
    });
    return new VRMLoaderPlugin(parser, { mtoonMaterialPlugin });
  });

  const gltf = await loader.loadAsync(url);
  const vrm = gltf.userData.vrm as VRM | undefined;
  if (!vrm) {
    throw new Error(`不是有效的 VRM 模型（缺少 userData.vrm）：${url}`);
  }
  return vrm;
}

/**
 * 加载 VRMA 动作文件（`.vrma`，含 VRMC_vrm_animation 扩展）。
 * @param url .vrma 的 URL
 * @returns 第一个 VRMAnimation（用 createVRMAnimationClip 转为 AnimationClip 播放）
 */
export async function loadVRMAnimation(url: string): Promise<VRMAnimation> {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
  const gltf = await loader.loadAsync(url);
  const animations = gltf.userData.vrmAnimations as VRMAnimation[] | undefined;
  if (!animations || animations.length === 0) {
    throw new Error(`不是有效的 VRMA 动作（缺少 userData.vrmAnimations）：${url}`);
  }
  return animations[0];
}