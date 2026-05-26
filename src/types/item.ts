export interface ContentItemsResponse {
  _meta: {
    timestamp: string;
    totalResults: number;
    start: number;
    offset: number;
    limit: number;
  };
  data: ContentItem[];
}

export interface ContentItemResponse {
  data: ContentItem;
}

export interface ItemPublishing {
  ZUID?: string;
  version?: number;
  publishAt?: string | null;
  unpublishAt?: string | null;
  _active?: boolean;
  active?: boolean;
}

export interface ItemPublishingsResponse {
  _meta?: {
    timestamp?: string;
    totalResults?: number;
    start?: number;
    offset?: number;
    limit?: number;
  };
  data?: ItemPublishing[];
}

export interface ContentItem {
  web: WebData;
  meta: MetaData;
  siblings: Record<string, string>; // e.g. { "en-US": "7-a8f694fceb-8vp0ff" }
  data: ContentFields;
  publishAt: string | null;
}

export interface WebData {
  version: number;
  versionZUID: string;
  metaDescription: string;
  metaTitle: string;
  metaLinkText: string;
  metaKeywords: string;
  parentZUID: string;
  pathPart: string;
  path: string;
  sitemapPriority: number;
  canonicalTagMode: number;
  canonicalQueryParamWhitelist: string;
  canonicalTagCustomValue: string | null;
  createdByUserZUID: string;
  createdAt: string;
  updatedAt: string;
}

export interface MetaData {
  ZUID: string;
  zid: number;
  masterZUID: string;
  contentModelZUID: string;
  contentModelName: string | null;
  sort: number;
  listed: boolean;
  version: number;
  langID: number;
  createdByUserZUID: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContentFields {
  address: string;
  city: string;
  classy_id: string | null;
  contact_number: string | null;
  contact_us_cta_header: string | null;
  contact_us_image: string | null;
  contact_us_page_link: string | null;
  contact_us_title: string | null;
  division: string;
  facebook_url_link: string | null;
  featured_article: string | null;
  gdos_id: string | null;
  hours_of_operation: string | null;
  instagram_url_link: string | null;
  latitude: number | null;
  linkedin_url_link: string | null;
  longitude: number | null;
  matrix_stats: string | null;
  name: string;
  og_image: string | null;
  page_layout: string | null;
  primary_card: string | null;
  primary_card_cta_text: string | null;
  property_type: string | null;
  redirect_url: string | null;
  secondary_card: string | null;
  secondary_card_cta_text: string | null;
  services_offered: string | null;
  should_redirect: number;
  site_name: string | null;
  state: string;
  symphony_site_id: string | null;
  territory: string;
  twitter_url_link: string | null;
  youtube_url_link: string | null;
  zipcode: string | null;
}
