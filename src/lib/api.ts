import axios from 'axios';
import type {
  FollowingListItem,
  HydratedPost,
  PublicUser,
  UserProfilePayload,
} from '../shared/facegramDomain';

export const apiClient = axios.create({
  baseURL: '/api/v1',
  headers: {
    Accept: 'application/json',
  },
});

let inMemoryBearerToken: string | null = null;

export function setApiAuthToken(token: string | null): void {
  inMemoryBearerToken = token;
  if (token) {
    apiClient.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete apiClient.defaults.headers.common.Authorization;
  }
}

export function getApiAuthToken(): string | null {
  return inMemoryBearerToken;
}

export interface AuthResponse {
  message: string;
  token: string;
  user: PublicUser;
}

export interface DiscoverUserItem extends PublicUser {
  is_your_account: boolean;
  following_status: 'not-following' | 'requested' | 'following';
  followers_count: number;
  posts_count: number;
}

export async function apiRegister(payload: {
  full_name: string;
  username: string;
  bio: string;
  password: string;
  is_private: boolean;
}): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/register', payload);
  return data;
}

export async function apiLogin(payload: {
  username: string;
  password: string;
}): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/login', payload);
  return data;
}

export async function apiLogout(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export async function apiGetMe(): Promise<UserProfilePayload> {
  const { data } = await apiClient.get<UserProfilePayload>('/me');
  return data;
}

export async function apiUpdateMyPrivacy(is_private: boolean): Promise<{ message: string; user: PublicUser }> {
  const { data } = await apiClient.patch<{ message: string; user: PublicUser }>(
    '/users/me/privacy',
    { is_private }
  );
  return data;
}

export async function apiGetFeedPosts(): Promise<HydratedPost[]> {
  const { data } = await apiClient.get<{ posts: HydratedPost[] }>('/posts');
  return data.posts;
}

export async function apiCreatePost(caption: string, files: File[]): Promise<HydratedPost> {
  const formData = new FormData();
  formData.append('caption', caption);
  for (const file of files) {
    formData.append('attachments', file);
  }
  const { data } = await apiClient.post<{ message: string; post: HydratedPost }>(
    '/posts',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  return data.post;
}

export async function apiDeletePost(postId: number): Promise<void> {
  await apiClient.delete(`/posts/${postId}`);
}

export async function apiGetFollowing(): Promise<FollowingListItem[]> {
  const { data } = await apiClient.get<{ following: FollowingListItem[] }>('/following');
  return data.following;
}

export async function apiGetUsers(query = ''): Promise<DiscoverUserItem[]> {
  const { data } = await apiClient.get<{ users: DiscoverUserItem[] }>('/users', {
    params: query ? { q: query } : undefined,
  });
  return data.users;
}

export async function apiGetUserProfile(username: string): Promise<UserProfilePayload> {
  const { data } = await apiClient.get<UserProfilePayload>(
    `/users/${encodeURIComponent(username)}`
  );
  return data;
}

export async function apiFollowUser(
  username: string
): Promise<{ message: string; status: 'following' | 'requested' }> {
  const { data } = await apiClient.post<{ message: string; status: 'following' | 'requested' }>(
    `/users/${encodeURIComponent(username)}/follow`
  );
  return data;
}

export async function apiUnfollowUser(username: string): Promise<{ message: string }> {
  const { data } = await apiClient.delete<{ message: string }>(
    `/users/${encodeURIComponent(username)}/unfollow`
  );
  return data;
}

export async function apiAcceptFollowRequest(username: string): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>(
    `/users/${encodeURIComponent(username)}/accept`
  );
  return data;
}

export async function apiRejectFollowRequest(username: string): Promise<{ message: string }> {
  const { data } = await apiClient.delete<{ message: string }>(
    `/users/${encodeURIComponent(username)}/reject`
  );
  return data;
}
