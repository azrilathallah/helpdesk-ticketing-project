<?php

namespace App\Services\Approval;

use App\Models\Approver;
use App\Models\Submission;
use App\Models\SubmissionApproval;
use App\Models\User;
use Illuminate\Support\Collection;

class ApprovalWorkflowService
{
    public function __construct(
        private ApprovalAuthorizationService $auth
    ) {}

    /**
     * @return array<int, array<string, mixed>>
     */
    public function stepsFor(Submission $submission): array
    {
        $submission->loadMissing(['requestor', 'approvals.actor']);

        $formKey = $this->auth->formKeyFor($submission);
        $definitions = $this->stepDefinitions($submission, $formKey);

        if (empty($definitions)) {
            return [];
        }

        $candidateMap = $this->resolveCandidatesByRole($submission, $formKey, $definitions);
        $approvals = $submission->approvals;
        $status = $submission->status;

        $stepStatuses = $this->resolveStepStatuses($definitions, $status, $approvals);

        $result = [];

        foreach ($definitions as $index => $definition) {
            $stepState = $stepStatuses[$index]['status'];
            $overrideRecord = $stepStatuses[$index]['record'] ?? null;

            $record = $overrideRecord;
            if ($record === null && $stepState === 'completed') {
                $record = $this->findLatestMatchingApproval($approvals, $definition['history_steps']);
            }

            $actedBy = null;
            $actedAt = null;

            if ($record !== null) {
                $actedBy = [
                    'id' => $record->acted_by,
                    'name' => $record->actor?->name,
                    'email' => $record->actor?->email,
                ];
                $actedAt = $record->created_at?->toISOString();
            }

            $result[] = [
                'key' => $definition['key'],
                'label' => $definition['label'],
                'role' => $definition['role'],
                'status' => $stepState,
                'acted_by' => $actedBy,
                'acted_at' => $actedAt,
                'approvers' => $candidateMap[$definition['role']] ?? [],
            ];
        }

        return $result;
    }

    /**
     * @return array<int, array{
     *     key: string,
     *     label: string,
     *     role: string,
     *     active_statuses: array<int, string>,
     *     revision_statuses: array<int, string>,
     *     history_steps: array<int, string>
     * }>
     */
    private function stepDefinitions(Submission $submission, string $formKey): array
    {
        $requestorSubmit = [
            'key' => 'requestor_submit',
            'label' => 'Requestor',
            'role' => ApprovalAuthorizationService::ROLE_REQUESTOR,
            'active_statuses' => [Submission::STATUS_DRAFT],
            'revision_statuses' => [Submission::STATUS_REVISION_REQUESTOR],
            'history_steps' => ['REQUESTOR_SUBMIT', 'REQUESTOR_RESUBMIT'],
        ];

        if ($formKey === 'support') {
            $hasCr = $this->isSupportCrFlow($submission);

            if ($hasCr) {
                return [
                    $requestorSubmit,
                    [
                        'key' => 'pic_cr',
                        'label' => 'SAP PIC Submit CR',
                        'role' => Approver::ROLE_PIC,
                        'active_statuses' => [Submission::STATUS_WAITING_PIC],
                        'revision_statuses' => [Submission::STATUS_REVISION_PIC],
                        'history_steps' => ['PIC_SUBMIT_CR'],
                    ],
                    [
                        'key' => 'requestor_approve',
                        'label' => 'Requestor Approval',
                        'role' => ApprovalAuthorizationService::ROLE_REQUESTOR,
                        'active_statuses' => [Submission::STATUS_REVIEW_REQUESTOR],
                        'revision_statuses' => [],
                        'history_steps' => ['REQUESTOR_APPROVE'],
                    ],
                    [
                        'key' => 'div_head',
                        'label' => 'Division Head',
                        'role' => ApprovalAuthorizationService::ROLE_DIV_HEAD,
                        'active_statuses' => [
                            Submission::STATUS_APPROVED_REQUESTOR,
                            Submission::STATUS_REVIEW_DIV_HEAD,
                        ],
                        'revision_statuses' => [],
                        'history_steps' => ['DIV_HEAD_APPROVE'],
                    ],
                    [
                        'key' => 'it_sap_head',
                        'label' => 'IT-SAP Head',
                        'role' => Approver::ROLE_IT_SAP_HEAD,
                        'active_statuses' => [
                            Submission::STATUS_APPROVED_DIV_HEAD,
                            Submission::STATUS_REVIEW_IT_SAP_HEAD,
                        ],
                        'revision_statuses' => [],
                        'history_steps' => ['IT_SAP_HEAD_APPROVE'],
                    ],
                    [
                        'key' => 'pic_resolve',
                        'label' => 'SAP PIC',
                        'role' => Approver::ROLE_PIC,
                        'active_statuses' => [Submission::STATUS_APPROVED_IT_SAP_HEAD],
                        'revision_statuses' => [],
                        'history_steps' => ['PIC_PROCESS'],
                    ],
                ];
            }

            return [
                $requestorSubmit,
                [
                    'key' => 'pic_resolve',
                    'label' => 'SAP PIC',
                    'role' => Approver::ROLE_PIC,
                    'active_statuses' => [Submission::STATUS_WAITING_PIC],
                    'revision_statuses' => [Submission::STATUS_REVISION_PIC],
                    'history_steps' => ['PIC_PROCESS'],
                ],
            ];
        }

        return match ($formKey) {
            'customer', 'vendor' => [
                $requestorSubmit,
                [
                    'key' => 'div_head',
                    'label' => 'Division Head',
                    'role' => ApprovalAuthorizationService::ROLE_DIV_HEAD,
                    'active_statuses' => [Submission::STATUS_REVIEW_DIV_HEAD],
                    'revision_statuses' => [],
                    'history_steps' => ['DIV_HEAD_APPROVE'],
                ],
                [
                    'key' => 'accounting_staff',
                    'label' => 'Accounting',
                    'role' => Approver::ROLE_ACCOUNTING_STAFF,
                    'active_statuses' => [Submission::STATUS_APPROVED_DIV_HEAD],
                    'revision_statuses' => [Submission::STATUS_REVISION_ACCOUNTING],
                    'history_steps' => ['ACCOUNTING_FILL', 'ACCOUNTING_REFILL'],
                ],
                [
                    'key' => 'accounting_head',
                    'label' => 'Accounting Head',
                    'role' => Approver::ROLE_ACCOUNTING_HEAD,
                    'active_statuses' => [Submission::STATUS_REVIEW_ACCOUNTING_HEAD],
                    'revision_statuses' => [],
                    'history_steps' => ['ACCOUNTING_HEAD_APPROVE'],
                ],
                [
                    'key' => 'tax_staff',
                    'label' => 'Tax',
                    'role' => Approver::ROLE_TAX_STAFF,
                    'active_statuses' => [Submission::STATUS_APPROVED_ACCOUNTING_HEAD],
                    'revision_statuses' => [Submission::STATUS_REVISION_TAX],
                    'history_steps' => ['TAX_FILL', 'TAX_REFILL'],
                ],
                [
                    'key' => 'tax_head',
                    'label' => 'Tax Head',
                    'role' => Approver::ROLE_TAX_HEAD,
                    'active_statuses' => [Submission::STATUS_REVIEW_TAX_HEAD],
                    'revision_statuses' => [],
                    'history_steps' => ['TAX_HEAD_APPROVE'],
                ],
                [
                    'key' => 'pic_resolve',
                    'label' => 'SAP PIC',
                    'role' => Approver::ROLE_PIC,
                    'active_statuses' => [
                        Submission::STATUS_APPROVED_TAX_HEAD,
                        Submission::STATUS_WAITING_PIC,
                    ],
                    'revision_statuses' => [],
                    'history_steps' => ['PIC_PROCESS'],
                ],
            ],
            'material' => $this->materialStepDefinitions($submission, $requestorSubmit),
            'gl' => [
                $requestorSubmit,
                [
                    'key' => 'acc_dept_head',
                    'label' => 'Accounting Dept Head',
                    'role' => Approver::ROLE_ACC_DEPT_HEAD,
                    'active_statuses' => [Submission::STATUS_REVIEW_ACC_DEPT_HEAD],
                    'revision_statuses' => [],
                    'history_steps' => ['ACC_DEPT_HEAD_APPROVE'],
                ],
                [
                    'key' => 'accounting_head',
                    'label' => 'Accounting Head',
                    'role' => Approver::ROLE_ACCOUNTING_HEAD,
                    'active_statuses' => [Submission::STATUS_APPROVED_ACC_DEPT_HEAD],
                    'revision_statuses' => [],
                    'history_steps' => ['ACCOUNTING_HEAD_APPROVE'],
                ],
                [
                    'key' => 'div_head',
                    'label' => 'Division Head',
                    'role' => ApprovalAuthorizationService::ROLE_DIV_HEAD,
                    'active_statuses' => [Submission::STATUS_APPROVED_ACCOUNTING_HEAD],
                    'revision_statuses' => [],
                    'history_steps' => ['DIV_HEAD_APPROVE'],
                ],
                [
                    'key' => 'pic_resolve',
                    'label' => 'SAP PIC',
                    'role' => Approver::ROLE_PIC,
                    'active_statuses' => [
                        Submission::STATUS_APPROVED_DIV_HEAD,
                        Submission::STATUS_WAITING_PIC,
                    ],
                    'revision_statuses' => [],
                    'history_steps' => ['PIC_PROCESS'],
                ],
            ],
            'user id', 'cost center and profit center' => [
                $requestorSubmit,
                [
                    'key' => 'div_head',
                    'label' => 'Division Head',
                    'role' => ApprovalAuthorizationService::ROLE_DIV_HEAD,
                    'active_statuses' => [Submission::STATUS_REVIEW_DIV_HEAD],
                    'revision_statuses' => [],
                    'history_steps' => ['DIV_HEAD_APPROVE'],
                ],
                [
                    'key' => 'pic_resolve',
                    'label' => 'SAP PIC',
                    'role' => Approver::ROLE_PIC,
                    'active_statuses' => [
                        Submission::STATUS_APPROVED_DIV_HEAD,
                        Submission::STATUS_WAITING_PIC,
                    ],
                    'revision_statuses' => [],
                    'history_steps' => ['PIC_PROCESS'],
                ],
            ],
            'wbs' => [
                $requestorSubmit,
                [
                    'key' => 'pic_resolve',
                    'label' => 'SAP PIC',
                    'role' => Approver::ROLE_PIC,
                    'active_statuses' => [Submission::STATUS_WAITING_PIC],
                    'revision_statuses' => [],
                    'history_steps' => ['PIC_PROCESS'],
                ],
            ],
            default => [$requestorSubmit],
        };
    }

    private function materialStepDefinitions(Submission $submission, array $requestorSubmit): array
    {
        $materialType = strtoupper(
            trim((string) (($submission->form_data ?? [])['materialType'] ?? ''))
        );

        if (in_array($materialType, ['YPRO', 'ZCOM'], true)) {
            return [
                $requestorSubmit,
                [
                    'key' => 'div_head',
                    'label' => 'Division Head',
                    'role' => ApprovalAuthorizationService::ROLE_DIV_HEAD,
                    'active_statuses' => [Submission::STATUS_REVIEW_DIV_HEAD],
                    'revision_statuses' => [],
                    'history_steps' => ['DIV_HEAD_APPROVE'],
                ],
                [
                    'key' => 'accounting_staff',
                    'label' => 'Accounting',
                    'role' => Approver::ROLE_ACCOUNTING_STAFF,
                    'active_statuses' => [Submission::STATUS_APPROVED_DIV_HEAD],
                    'revision_statuses' => [Submission::STATUS_REVISION_ACCOUNTING],
                    'history_steps' => ['ACCOUNTING_FILL', 'ACCOUNTING_REFILL'],
                ],
                [
                    'key' => 'accounting_head',
                    'label' => 'Accounting Head',
                    'role' => Approver::ROLE_ACCOUNTING_HEAD,
                    'active_statuses' => [Submission::STATUS_REVIEW_ACCOUNTING_HEAD],
                    'revision_statuses' => [],
                    'history_steps' => ['ACCOUNTING_HEAD_APPROVE'],
                ],
                [
                    'key' => 'pic_resolve',
                    'label' => 'SAP PIC',
                    'role' => Approver::ROLE_PIC,
                    'active_statuses' => [
                        Submission::STATUS_APPROVED_ACCOUNTING_HEAD,
                        Submission::STATUS_WAITING_PIC,
                    ],
                    'revision_statuses' => [],
                    'history_steps' => ['PIC_PROCESS'],
                ],
            ];
        }

        return [
            $requestorSubmit,
            [
                'key' => 'div_head',
                'label' => 'Division Head',
                'role' => ApprovalAuthorizationService::ROLE_DIV_HEAD,
                'active_statuses' => [Submission::STATUS_REVIEW_DIV_HEAD],
                'revision_statuses' => [],
                'history_steps' => ['DIV_HEAD_APPROVE'],
            ],
            [
                'key' => 'pic_resolve',
                'label' => 'SAP PIC',
                'role' => Approver::ROLE_PIC,
                'active_statuses' => [
                    Submission::STATUS_APPROVED_DIV_HEAD,
                    Submission::STATUS_WAITING_PIC,
                ],
                'revision_statuses' => [],
                'history_steps' => ['PIC_PROCESS'],
            ],
        ];
    }

    private function isSupportCrFlow(Submission $submission): bool
    {
        $formData = $submission->form_data ?? [];
        if (!empty($formData['hasCrForm'])) {
            return true;
        }

        if (in_array($submission->status, [
            Submission::STATUS_REVIEW_REQUESTOR,
            Submission::STATUS_APPROVED_REQUESTOR,
            Submission::STATUS_REVIEW_DIV_HEAD,
            Submission::STATUS_APPROVED_DIV_HEAD,
            Submission::STATUS_REVIEW_IT_SAP_HEAD,
            Submission::STATUS_APPROVED_IT_SAP_HEAD,
            Submission::STATUS_REVISION_PIC,
        ], true)) {
            return true;
        }

        return $submission->approvals->contains(
            fn(SubmissionApproval $approval) => $approval->step === 'PIC_SUBMIT_CR'
        );
    }

    /**
     * @param array<int, array<string, mixed>> $definitions
     * @param Collection<int, SubmissionApproval> $approvals
     * @return array<int, array{status: string, record: ?SubmissionApproval}>
     */
    private function resolveStepStatuses(
        array $definitions,
        string $submissionStatus,
        Collection $approvals
    ): array {
        $count = count($definitions);
        $states = [];

        if ($submissionStatus === Submission::STATUS_TICKET_SOLVED) {
            for ($index = 0; $index < $count; $index++) {
                $states[$index] = ['status' => 'completed', 'record' => null];
            }
            return $states;
        }

        if ($submissionStatus === Submission::STATUS_TICKET_REJECTED) {
            $rejectRecord = $approvals->last(
                fn(SubmissionApproval $approval) => $approval->action === 'REJECTED'
            );

            $rejectedIndex = null;
            if ($rejectRecord !== null) {
                $rejectedIndex = $this->findStepIndexForStatus($definitions, (string) $rejectRecord->step);
            }

            if ($rejectedIndex === null) {
                $lastCompleted = $this->findLastCompletedIndex($definitions, $approvals);
                $rejectedIndex = min($lastCompleted + 1, $count - 1);
            }

            for ($index = 0; $index < $count; $index++) {
                if ($index < $rejectedIndex) {
                    $states[$index] = ['status' => 'completed', 'record' => null];
                } elseif ($index === $rejectedIndex) {
                    $states[$index] = ['status' => 'rejected', 'record' => $rejectRecord];
                } else {
                    $states[$index] = ['status' => 'skipped', 'record' => null];
                }
            }
            return $states;
        }

        if ($submissionStatus === Submission::STATUS_TICKET_CANCELLED) {
            $cancelRecord = $approvals->last(
                fn(SubmissionApproval $approval) => $approval->action === 'CANCELLED'
            );

            $lastCompleted = $this->findLastCompletedIndex($definitions, $approvals);
            $cancelledIndex = min($lastCompleted + 1, $count - 1);

            for ($index = 0; $index < $count; $index++) {
                if ($index <= $lastCompleted) {
                    $states[$index] = ['status' => 'completed', 'record' => null];
                } elseif ($index === $cancelledIndex) {
                    $states[$index] = ['status' => 'cancelled', 'record' => $cancelRecord];
                } else {
                    $states[$index] = ['status' => 'skipped', 'record' => null];
                }
            }
            return $states;
        }

        $currentIndex = null;
        $isRevision = false;

        foreach ($definitions as $index => $definition) {
            if (in_array($submissionStatus, $definition['revision_statuses'], true)) {
                $currentIndex = $index;
                $isRevision = true;
                break;
            }
            if (in_array($submissionStatus, $definition['active_statuses'], true)) {
                $currentIndex = $index;
                $isRevision = false;
                break;
            }
        }

        if ($currentIndex === null) {
            $lastCompleted = $this->findLastCompletedIndex($definitions, $approvals);
            $currentIndex = min($lastCompleted + 1, $count - 1);
        }

        for ($index = 0; $index < $count; $index++) {
            if ($index < $currentIndex) {
                $states[$index] = ['status' => 'completed', 'record' => null];
            } elseif ($index === $currentIndex) {
                $states[$index] = [
                    'status' => $isRevision ? 'revision' : 'current',
                    'record' => null,
                ];
            } else {
                $states[$index] = ['status' => 'pending', 'record' => null];
            }
        }

        return $states;
    }

    private function findStepIndexForStatus(array $definitions, string $status): ?int
    {
        foreach ($definitions as $index => $definition) {
            if (
                in_array($status, $definition['active_statuses'], true)
                || in_array($status, $definition['revision_statuses'], true)
            ) {
                return $index;
            }
        }

        return null;
    }

    private function findLastCompletedIndex(array $definitions, Collection $approvals): int
    {
        $lastCompleted = -1;

        foreach ($definitions as $index => $definition) {
            if ($this->findLatestMatchingApproval($approvals, $definition['history_steps']) !== null) {
                $lastCompleted = $index;
            }
        }

        return $lastCompleted;
    }

    /**
     * @param Collection<int, SubmissionApproval> $approvals
     * @param array<int, string> $historySteps
     */
    private function findLatestMatchingApproval(
        Collection $approvals,
        array $historySteps
    ): ?SubmissionApproval {
        if (empty($historySteps)) {
            return null;
        }

        return $approvals->last(
            fn(SubmissionApproval $approval) => in_array($approval->step, $historySteps, true)
        );
    }

    /**
     * Resolve candidate approver lists per role in a minimal number of queries.
     *
     * @param array<int, array<string, mixed>> $definitions
     * @return array<string, array<int, array{name: string, email: ?string}>>
     */
    private function resolveCandidatesByRole(
        Submission $submission,
        string $formKey,
        array $definitions
    ): array {
        $roles = collect($definitions)->pluck('role')->unique()->values()->all();
        $result = [];

        if (in_array(ApprovalAuthorizationService::ROLE_REQUESTOR, $roles, true)) {
            $requestor = $submission->requestor;
            $result[ApprovalAuthorizationService::ROLE_REQUESTOR] = $requestor
                ? [[
                    'name' => $requestor->name ?: ($requestor->email ?: 'Requestor'),
                    'email' => $requestor->email,
                ]]
                : [];
        }

        $divHeadEmail = strtolower(trim((string) ($submission->requestor?->divhead ?? '')));
        $approverTableRoles = array_values(array_diff($roles, [
            ApprovalAuthorizationService::ROLE_REQUESTOR,
            ApprovalAuthorizationService::ROLE_DIV_HEAD,
        ]));

        $approverEntries = collect();
        if (!empty($approverTableRoles) && $formKey !== '') {
            $today = now()->toDateString();

            $approverEntries = Approver::query()
                ->whereNotNull('start_date')
                ->whereNotNull('end_date')
                ->whereDate('start_date', '<=', $today)
                ->whereDate('end_date', '>=', $today)
                ->whereIn('role', $approverTableRoles)
                ->whereRaw('LOWER(TRIM(form_key)) IN (?, ?)', [$formKey, '*'])
                ->get();
        }

        $emailsToLookup = [];
        $niksToLookup = [];

        if ($divHeadEmail !== '' && in_array(ApprovalAuthorizationService::ROLE_DIV_HEAD, $roles, true)) {
            $emailsToLookup[] = $divHeadEmail;
        }

        foreach ($approverEntries as $entry) {
            $email = strtolower(trim((string) ($entry->email ?? '')));
            $nik = strtoupper(trim((string) ($entry->nik ?? '')));
            if ($email !== '') {
                $emailsToLookup[] = $email;
            }
            if ($nik !== '') {
                $niksToLookup[] = $nik;
            }
        }

        $emailsToLookup = array_values(array_unique($emailsToLookup));
        $niksToLookup = array_values(array_unique($niksToLookup));

        $usersByEmail = [];
        $usersByNik = [];

        if (!empty($emailsToLookup) || !empty($niksToLookup)) {
            $users = User::query()
                ->select(['id', 'name', 'email', 'nik'])
                ->where(function ($query) use ($emailsToLookup, $niksToLookup) {
                    if (!empty($emailsToLookup)) {
                        $placeholders = implode(',', array_fill(0, count($emailsToLookup), '?'));
                        $query->whereRaw("LOWER(TRIM(email)) IN ({$placeholders})", $emailsToLookup);
                    }
                    if (!empty($niksToLookup)) {
                        $placeholders = implode(',', array_fill(0, count($niksToLookup), '?'));
                        $query->orWhereRaw("UPPER(TRIM(nik)) IN ({$placeholders})", $niksToLookup);
                    }
                })
                ->get();

            foreach ($users as $user) {
                $emailKey = strtolower(trim((string) ($user->email ?? '')));
                $nikKey = strtoupper(trim((string) ($user->nik ?? '')));
                if ($emailKey !== '') {
                    $usersByEmail[$emailKey] = $user;
                }
                if ($nikKey !== '') {
                    $usersByNik[$nikKey] = $user;
                }
            }
        }

        if (in_array(ApprovalAuthorizationService::ROLE_DIV_HEAD, $roles, true)) {
            if ($divHeadEmail !== '') {
                $divHeadUser = $usersByEmail[$divHeadEmail] ?? null;
                $result[ApprovalAuthorizationService::ROLE_DIV_HEAD] = [[
                    'name' => $divHeadUser?->name ?: $divHeadEmail,
                    'email' => $divHeadUser?->email ?: $divHeadEmail,
                ]];
            } else {
                $result[ApprovalAuthorizationService::ROLE_DIV_HEAD] = [];
            }
        }

        $ticketModule = $formKey === 'support'
            ? strtoupper($this->auth->submissionSupportModule($submission))
            : '';
        $materialType = $formKey === 'material'
            ? $this->auth->submissionMaterialType($submission)
            : '';

        foreach ($approverTableRoles as $role) {
            $targetRole = strtoupper(trim($role));
            $seen = [];
            $candidates = [];

            foreach ($approverEntries as $entry) {
                $entryRole = strtoupper(trim((string) $entry->role));
                if ($entryRole !== $targetRole) {
                    continue;
                }

                if ($formKey === 'support' && $targetRole === Approver::ROLE_PIC && $ticketModule !== '') {
                    $entryModule = strtoupper(trim((string) ($entry->module ?? '')));
                    if ($entryModule !== $ticketModule && $entryModule !== '*') {
                        continue;
                    }
                }

                if (
                    $formKey === 'material'
                    && $targetRole === Approver::ROLE_PIC
                    && !$this->auth->approverMatchesMaterialType($entry, $materialType)
                ) {
                    continue;
                }

                $emailKey = strtolower(trim((string) ($entry->email ?? '')));
                $nikKey = strtoupper(trim((string) ($entry->nik ?? '')));
                $dedupeKey = $emailKey !== '' ? "email:{$emailKey}" : "nik:{$nikKey}";

                if ($dedupeKey === 'nik:' || isset($seen[$dedupeKey])) {
                    continue;
                }
                $seen[$dedupeKey] = true;

                $matchedUser = ($emailKey !== '' ? ($usersByEmail[$emailKey] ?? null) : null)
                    ?? ($nikKey !== '' ? ($usersByNik[$nikKey] ?? null) : null);

                $name = $matchedUser?->name
                    ?: ($entry->email ? trim((string) $entry->email) : trim((string) $entry->nik));
                $email = $matchedUser?->email ?: ($entry->email ? trim((string) $entry->email) : null);

                if ($name !== '') {
                    $candidates[] = [
                        'name' => $name,
                        'email' => $email,
                    ];
                }
            }

            $result[$role] = $candidates;
        }

        return $result;
    }
}
