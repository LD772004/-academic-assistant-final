// SPDX-License-Identifier: MIT

export interface Announcement {
  id: bigint;
  contentHash: string;
  category: string;
  targetGroup: string;
  timestamp: bigint;
  publisher: string;
}

export interface Document {
  fileHash: string;
  fileName: string;
  targetGroup: string;
  timestamp: bigint;
}

export interface Acknowledgment {
  announcementId: bigint;
  student: string;
  timestamp: bigint;
}

export type Role = "ADMIN" | "PROFESSOR" | "STUDENT" | "NONE";

export interface UserGroup {
  account: string;
  group: string;
}
