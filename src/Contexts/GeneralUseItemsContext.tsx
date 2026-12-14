import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { fetchWithAuth } from "../Utils/fetchWithAuth";

const BASE_PATH = "/general-use-items";

// ==============================
// TYPES
// ==============================

export interface GeneralUseCategory {
  id: number;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface GeneralUseTag {
  id: number;
  category_id: number;
  description: string;
  category_description?: string;
  created_at: string;
  updated_at: string;
}

export interface GeneralUseItem {
  id: number;
  category_id: number;
  tag_id: number | null;
  description: string;
  is_active: boolean;
  category_description?: string;
  tag_description?: string | null;
  created_at: string;
  updated_at: string;
}

interface GeneralUseItemsContextType {
  categories: GeneralUseCategory[];
  tags: GeneralUseTag[];
  items: GeneralUseItem[];

  loading: boolean;
  error: string | null;
  hasAccess: boolean;

  fetchCategories: () => Promise<boolean>;
fetchTags: () => Promise<boolean>;
fetchItems: () => Promise<boolean>;
  refreshAll: () => Promise<void>;

  createCategory: (
    description: string
  ) => Promise<GeneralUseCategory>;

  createTag: (
    category_id: number,
    description: string
  ) => Promise<GeneralUseTag>;

  createItem: (
    category_id: number,
    tag_id: number | null,
    description: string
  ) => Promise<GeneralUseItem>;

  getTagsByCategory: (category_id: number) => GeneralUseTag[];
  getItemsByCategory: (category_id: number) => GeneralUseItem[];
  getItemsByTag: (tag_id: number) => GeneralUseItem[];
}

// ==============================
// CONTEXT
// ==============================

const GeneralUseItemsContext =
  createContext<GeneralUseItemsContextType | undefined>(
    undefined
  );

function sortByDescription<T extends { description: string }>(
  values: T[]
): T[] {
  return [...values].sort((a, b) =>
    a.description.localeCompare(b.description, "fr-CA")
  );
}

// ==============================
// PROVIDER
// ==============================

export function GeneralUseItemsProvider({
  children,
 
}: {
  children: ReactNode;
 
}) {
  const [categories, setCategories] = useState<GeneralUseCategory[]>([]);
  const [tags, setTags] = useState<GeneralUseTag[]>([]);
  const [items, setItems] = useState<GeneralUseItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasAccess, setHasAccess] = useState(false);

  // ==============================
  // GET REQUESTS
  // ==============================

const fetchCategories = useCallback(async () => {
  const data = await fetchWithAuth<GeneralUseCategory[]>(
    `${BASE_PATH}/categories`,
    { optionalAuth: true }
  );

  setCategories(sortByDescription(data ?? []));

  return data !== null;
}, []);

const fetchTags = useCallback(async () => {
  const data = await fetchWithAuth<GeneralUseTag[]>(
    `${BASE_PATH}/tags`,
    { optionalAuth: true }
  );

  setTags(sortByDescription(data ?? []));

  return data !== null;
}, []);

const fetchItems = useCallback(async () => {
  const data = await fetchWithAuth<GeneralUseItem[]>(
    `${BASE_PATH}/items`,
    { optionalAuth: true }
  );

  const activeItems = (data ?? []).filter(
    (item) => item.is_active !== false
  );

  setItems(sortByDescription(activeItems));

  return data !== null;
}, []);

const refreshAll = useCallback(async () => {
  setLoading(true);
  setError(null);
  setHasAccess(false);

  try {
    const results = await Promise.all([
      fetchCategories(),
      fetchTags(),
      fetchItems(),
    ]);

    setHasAccess(results.every(Boolean));
  } catch (error) {
    setError(
      error instanceof Error
        ? error.message
        : "Impossible de charger les données de l'inventaire."
    );
  } finally {
    setLoading(false);
  }
}, [fetchCategories, fetchTags, fetchItems]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshAll();
  }, [refreshAll]);

  // ==============================
  // CREATE CATEGORY
  // ==============================

  const createCategory = async (
    description: string
  ): Promise<GeneralUseCategory> => {
    const category = await fetchWithAuth<GeneralUseCategory>(
      `${BASE_PATH}/categories`,
      {
        method: "POST",
        body: { description },
      }
    );

    setCategories((previous) =>
      sortByDescription([...previous, category])
    );

    return category;
  };

  // ==============================
  // CREATE TAG
  // ==============================

  const createTag = async (
    category_id: number,
    description: string
  ): Promise<GeneralUseTag> => {
    const data = await fetchWithAuth<GeneralUseTag>(
      `${BASE_PATH}/tags`,
      {
        method: "POST",
        body: {
          category_id,
          description,
        },
      }
    );

    const tag: GeneralUseTag = {
      ...data,
      category_description: categories.find(
        (category) => category.id === category_id
      )?.description,
    };

    setTags((previous) =>
      sortByDescription([...previous, tag])
    );

    return tag;
  };

  // ==============================
  // CREATE ITEM
  // ==============================

  const createItem = async (
    category_id: number,
    tag_id: number | null,
    description: string
  ): Promise<GeneralUseItem> => {
    const data = await fetchWithAuth<GeneralUseItem>(
      `${BASE_PATH}/items`,
      {
        method: "POST",
        body: {
          category_id,
          tag_id,
          description,
        },
      }
    );

    const item: GeneralUseItem = {
      ...data,
      category_description: categories.find(
        (category) => category.id === category_id
      )?.description,
      tag_description:
        tags.find((tag) => tag.id === tag_id)?.description ?? null,
    };

    setItems((previous) =>
      sortByDescription([...previous, item])
    );

    return item;
  };

  // ==============================
  // FILTERING HELPERS
  // ==============================

  const getTagsByCategory = (category_id: number) =>
    tags.filter((tag) => tag.category_id === category_id);

  const getItemsByCategory = (category_id: number) =>
    items.filter((item) => item.category_id === category_id);

  const getItemsByTag = (tag_id: number) =>
    items.filter((item) => item.tag_id === tag_id);

  // ==============================
  // PROVIDER VALUE
  // ==============================

  return (
    <GeneralUseItemsContext.Provider
      value={{
        categories,
        tags,
        items,
        loading,
        error,
        hasAccess,
        fetchCategories,
        fetchTags,
        fetchItems,
        refreshAll,
        createCategory,
        createTag,
        createItem,
        getTagsByCategory,
        getItemsByCategory,
        getItemsByTag,
      }}
    >
      {children}
    </GeneralUseItemsContext.Provider>
  );
}

// ==============================
// CUSTOM HOOK
// ==============================

// eslint-disable-next-line react-refresh/only-export-components
export function useGeneralUseItems() {
  const context = useContext(GeneralUseItemsContext);

  if (!context) {
    throw new Error(
      "useGeneralUseItems must be used within GeneralUseItemsProvider"
    );
  }

  return context;
}
