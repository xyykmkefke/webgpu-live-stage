import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  MToonMaterialLoaderPlugin,
  VRMLoaderPlugin,
  type VRM,
} from '@pixiv/three-vrm';
import { MToonNodeMaterial } from '@pixiv/three-vrm/nodes';

/**
 * 加载标准 VRM 1.0 模型（WebGPU / MToonNodeMaterial 版）。
 *
 * 关键：three 的 WebGPURenderer 需要 NodeMaterial，因此把 `MToonMaterialLoaderPlugin`
 * 的 `materialType` 指定为 `MToonNodeMaterial`（要求 three r174+），再传给 `VRMLoaderPlugin`。
 * 解析完成后从 `gltf.userData.vrm` 取出 VRM 实例（含 scene / humanoid / expression /
 * springBoneManager 等），供渲染循环调用 `vrm.update(delta)` 驱动表情与物理。
 *
 * @param url .vrm 模型的 URL（相对 assets 目录或 http 地址）
 * @returns 解析后的 VRM 实例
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