import { APIEndpoint } from "@/models/api-endpoint";
import { BaseAPI } from "./base-api";

export type ComplianceDocument = {
  document_id: string;
  food_truck_id?: any;
  vendor_user_id?: any;
  document_scope?: "PAYEE" | "TRUCK_UNIT" | string;
  truck_unit_id?: any;
  document_type: string;
  version: number;
  revalidation_cycle?: number;
  revalidation_attempt?: number;
  title?: string | null;
  file_url: string;
  access_url?: string | null;
  file_key?: string | null;
  original_name?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  issue_date?: string | null;
  vendor_entered_issue_date?: string | null;
  expiration_date?: string | null;
  vendor_entered_expiration_date?: string | null;
  extracted_fields?: Record<string, any>;
  ocr_status: string;
  ocr_error_message?: string | null;
  review_status: string;
  review_notes?: string | null;
  archived_at?: string | null;
  archived_reason?: string | null;
  replaced_by_document_id?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type ComplianceDashboard = {
  total_documents: number;
  pending_review: number;
  verified: number;
  rejected: number;
  expired: number;
  expiring_soon: number;
  by_review_status: Record<string, number>;
  by_document_type: Record<string, number>;
  by_score_color?: Record<string, number>;
  vendor_scores?: VendorComplianceScore[];
};

export type VendorComplianceScore = {
  food_truck_id: string;
  vendor_user_id?: string | null;
  vendor_name: string;
  vendor_email?: string | null;
  plan_name?: string | null;
  score: number;
  score_color: "red" | "orange" | "yellow" | "green" | string;
  score_color_hex?: string;
  score_label: string;
  eligible: boolean;
  grandfathered?: boolean;
  grandfather_cutoff_date?: string;
  missing_requirements?: string[];
  expiring_requirements?: string[];
  pending_requirements?: string[];
  rejected_requirements?: string[];
};

export type ProviderVerification = {
  verification_id: string;
  provider: "COMPLYCUBE" | "COBALT" | string;
  check_type: "SSN" | "TIN" | "SOS" | string;
  status: string;
  safe_result_code?: string | null;
  safe_reason?: string | null;
  submitted_at?: string | null;
  completed_at?: string | null;
};

export type VendorComplianceSummary = {
  score: number;
  core_components?: Array<{ type: string; label: string; verified: boolean; weight: number }>;
  external_verification?: {
    provider: string;
    status: string;
    checks: ProviderVerification[];
  };
};

class VendorComplianceApiService extends BaseAPI {
  getDashboard() {
    return this.get<{ data: { dashboard: ComplianceDashboard } }>(
      `${APIEndpoint.VENDOR_COMPLIANCE}/admin/dashboard`,
    );
  }

  getFoodTruckSummary(foodTruckId: string) {
    return this.get<{ data: { compliance: VendorComplianceSummary } }>(
      `${APIEndpoint.VENDOR_COMPLIANCE}/food-truck/${foodTruckId}`,
    );
  }

  submitDocumentsForOcr(foodTruckId: string, documentTypes?: string[]) {
    return this.post<{
      data: {
        complianceDocumentList: ComplianceDocument[];
        compliance: VendorComplianceSummary;
      };
    }>(
      `${APIEndpoint.VENDOR_COMPLIANCE}/food-truck/${foodTruckId}/submit`,
      documentTypes?.length ? { document_types: documentTypes } : {},
    );
  }

  listDocuments(params?: {
    page?: number;
    limit?: number;
    review_status?: string;
    document_type?: string;
    food_truck_id?: string;
    archived?: boolean;
  }) {
    return this.get<{
      data: {
        complianceDocumentList: ComplianceDocument[];
        records?: ComplianceDocument[];
        total: number;
        page: number;
        totalPages: number;
      };
    }>(`${APIEndpoint.VENDOR_COMPLIANCE}/admin/documents`, { params });
  }

  reviewDocument(
    documentId: string,
    payload: {
      review_status: "verified" | "rejected" | "expired";
      review_notes?: string;
      expiration_date?: string | null;
      issue_date?: string | null;
      extracted_fields?: Record<string, any>;
    },
  ) {
    return this.patch(
      `${APIEndpoint.VENDOR_COMPLIANCE}/admin/documents/${documentId}/review`,
      payload,
    );
  }

  updateDocumentDates(
    documentId: string,
    payload: {
      expiration_date?: string | null;
      issue_date?: string | null;
    },
  ) {
    return this.patch(
      `${APIEndpoint.VENDOR_COMPLIANCE}/admin/documents/${documentId}`,
      payload,
    );
  }

  archiveDocument(documentId: string, payload?: { reason?: string }) {
    return this.patch(
      `${APIEndpoint.VENDOR_COMPLIANCE}/admin/documents/${documentId}/archive`,
      payload || {},
    );
  }

  uploadDocument(
    foodTruckId: string,
    file: File,
    data: {
      title?: string;
      document_type: string;
	      replace_existing?: boolean;
	      issue_date?: string | null;
	      expiration_date?: string | null;
	      sanitation_grade?: string | null;
	      review_status?: "pending_review" | "verified";
	    },
	  ) {
    const fd = new FormData();
    fd.append("file", file);
    if (data.title) fd.append("title", data.title);
    fd.append("document_type", data.document_type);
	    if (data.replace_existing) fd.append("replace_existing", "true");
	    if (data.issue_date) fd.append("issue_date", data.issue_date);
	    if (data.expiration_date) fd.append("expiration_date", data.expiration_date);
	    if (data.sanitation_grade) fd.append("sanitation_grade", data.sanitation_grade);
	    if (data.review_status) fd.append("review_status", data.review_status);

    return this.post(
      `${APIEndpoint.VENDOR_COMPLIANCE}/food-truck/${foodTruckId}/documents`,
      fd,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );
  }
}

export const vendorComplianceApiService = new VendorComplianceApiService();
