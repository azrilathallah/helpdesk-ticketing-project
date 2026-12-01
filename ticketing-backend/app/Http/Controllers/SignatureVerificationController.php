<?php

namespace App\Http\Controllers;

use App\Models\Submission;
use App\Models\SubmissionApproval;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class SignatureVerificationController extends Controller
{
    /**
     * @var array<string, array{steps: list<string>, actions: list<string>, fallback_requestor?: bool}>
     */
    private const ROLE_MAP = [
        'requestor' => [
            'steps' => ['REQUESTOR_SUBMIT', 'REQUESTOR_RESUBMIT'],
            'actions' => ['SUBMITTED', 'RESUBMITTED'],
            'fallback_requestor' => true,
        ],
        'cr_requestor' => [
            'steps' => ['REQUESTOR_APPROVE', 'REQUESTOR_SUBMIT', 'REQUESTOR_RESUBMIT'],
            'actions' => ['APPROVED', 'SUBMITTED', 'RESUBMITTED'],
            'fallback_requestor' => true,
        ],
        'acc_dept_head' => [
            'steps' => ['ACC_DEPT_HEAD_APPROVE'],
            'actions' => ['APPROVED'],
        ],
        'div_head' => [
            'steps' => ['DIV_HEAD_APPROVE'],
            'actions' => ['APPROVED'],
        ],
        'accounting' => [
            'steps' => ['ACCOUNTING_HEAD_APPROVE'],
            'actions' => ['APPROVED'],
        ],
        'tax' => [
            'steps' => ['TAX_HEAD_APPROVE'],
            'actions' => ['APPROVED'],
        ],
        'it_sap_head' => [
            'steps' => ['IT_SAP_HEAD_APPROVE'],
            'actions' => ['APPROVED'],
        ],
        'pic' => [
            'steps' => ['PIC_PROCESS'],
            'actions' => ['SOLVED'],
        ],
    ];

    public function show(Request $request, string $submission, string $role): JsonResponse|RedirectResponse
    {
        if (!$request->expectsJson()) {
            $queryString = $request->getQueryString();
            $frontendUrl = '/ticketing/verify-signature/' . rawurlencode($submission) . '/' . rawurlencode($role);
            if ($queryString !== null && $queryString !== '') {
                $frontendUrl .= '?' . $queryString;
            }

            return redirect()->to($frontendUrl);
        }

        if (!$request->hasValidRelativeSignature()) {
            return $this->invalidResponse(
                'This digital signature is invalid or the verification link has been tampered with.'
            );
        }

        $roleConfig = self::ROLE_MAP[$role] ?? null;
        if ($roleConfig === null) {
            return $this->invalidResponse('Unrecognized signer role.');
        }

        $submissionModel = Submission::query()
            ->with(['requestor', 'approvals.actor'])
            ->find($submission);

        if ($submissionModel === null) {
            return $this->invalidResponse('Document record not found.');
        }

        $approvalId = $request->query('approval');
        $approval = null;

        if ($approvalId !== null && $approvalId !== '') {
            $approval = $submissionModel->approvals
                ->first(fn(SubmissionApproval $item) => (string) $item->id === (string) $approvalId);

            if (
                $approval === null
                || !in_array($approval->step, $roleConfig['steps'], true)
                || !in_array($approval->action, $roleConfig['actions'], true)
            ) {
                return $this->invalidResponse(
                    'Approval record not found or does not match this document.'
                );
            }
        } else {
            $approval = $submissionModel->approvals
                ->filter(fn(SubmissionApproval $item) => in_array($item->step, $roleConfig['steps'], true) && in_array($item->action, $roleConfig['actions'], true))
                ->last();
        }

        /** @var User|null $signer */
        $signer = $approval?->actor;
        $signedAt = $approval?->created_at;

        if ($signer === null && !empty($roleConfig['fallback_requestor']) && $submissionModel->requestor) {
            $signer = $submissionModel->requestor;
            $signedAt = $signedAt ?? $submissionModel->created_at;
        }

        if ($signer === null) {
            return $this->invalidResponse(
                'Signer information is not available for this approval stage.'
            );
        }

        $signedAtFormatted = $signedAt
            ? Carbon::parse($signedAt)->timezone('Asia/Jakarta')->format('d F Y, H:i') . ' WIB'
            : '-';

        $formType = implode(' - ', array_filter(
            [$submissionModel->type, $submissionModel->category, $submissionModel->sub_category],
            fn($value) => is_string($value) && trim($value) !== ''
        )) ?: '-';

        return response()->json([
            'is_valid' => true,
            'signer' => [
                'name' => $signer->name ?? '-',
                'nik' => $signer->nik ?? '-',
                'position' => $signer->position ?? '-',
                'division' => $signer->division ?? '-',
                'department' => $signer->department ?? '-',
                'email' => $signer->email ?? '-',
            ],
            'document' => [
                'number' => $submissionModel->number ?? '-',
                'form_type' => $formType,
                'signed_at' => $signedAtFormatted,
            ],
        ]);
    }

    private function invalidResponse(string $message): JsonResponse
    {
        return response()->json([
            'is_valid' => false,
            'error_message' => $message,
        ]);
    }
}
