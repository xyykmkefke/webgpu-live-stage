import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, type VRM } from '@pixiv/three-vrm';

/**
 * 加载标准 VRM 1.0 模型。
 *
 * 使用 three 的 GLTFLoader 并以插件方式挂载 @pixiv/three-vrm 的 VRMLoaderPlugin，
 * 解析完成后从 gltf.userData.vrm 取出 VRM 实例（含 scene / humanoid / expression /
 * springBoneManager 等），供渲染循环调用 vrm.update(delta) 驱动表情与物理。
 *
 * @param url .vrm 模型的 URL（可以是相对 assets 目录或 http 地址）
 * @returns 解析后的 VRM 实例
 */
export async function loadVRM(url: string): Promise<VRM> {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));

  const gltf = await loader.loadAsync(url);
  const vrm = gltf.userData.vrm as VRM | undefined;

  if (!vrm) {
    throw new Error(`不是有效的 VRM 模型（缺少 userData.vrm）：${url}`);
  }

  // VRM 模型朝向 -Z，若舞台相机位于 +Z 需要旋转 180° 让其面向相机。
  // 具体朝向在接入真实场景时按需调整，此处保留注释说明。
  return vrm;
}