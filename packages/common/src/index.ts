/* 菜单结构类型（与协议采购原型 @prototype/common 保持一致的结构约定） */

export interface NavigationLeaf {
  /** 路由 path */
  key: string;
  /** 菜单显示名 */
  label: string;
  /** 跳转地址（默认取 key） */
  path?: string;
}

export interface NavigationItem extends NavigationLeaf {
  children?: NavigationLeaf[];
}

export interface NavigationGroup {
  key: string;
  label: string;
  children: NavigationItem[];
}
