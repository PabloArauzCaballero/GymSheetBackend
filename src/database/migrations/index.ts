import { onboardingRepiInputsMigration } from "./202612300201-onboarding-repi-inputs";
import { exerciseTrainingTraitsMigration } from "./202612300202-exercise-training-traits";
import { hardeningExerciseDataMigration } from "./202607170001-hardening-exercise-data";
import { facilitiesMembershipMigration } from "./202607190001-facilities-membership";
import { accessNotificationsOutboxMigration } from "./202607190002-access-notifications-outbox";
import { legacyImportStagingMigration } from "./202607190003-legacy-import-staging";
import { equipmentPlanCustomerDetailsMigration } from "./202607190004-equipment-plan-customer-details";
import { notificationPreferencesMigration } from "./202607190005-notification-preferences";
import { domainEventsAndMembershipHistoryMigration } from "./202607190006-domain-events-and-membership-history";
import { exerciseDatasetSyncStateMigration } from "./202607220001-exercise-dataset-sync-state";
import { customerExperienceMigration } from "./202607220002-customer-experience";
import { trainingPlansRoutinesMigration } from "./202608010001-training-plans-routines";
import { localExerciseMediaUrlMigration } from "./202608130001-local-exercise-media-url";
import { exerciseMusclesAndRatingsMigration } from "./202608130002-exercise-muscles-and-ratings";
import { routineRecurrenceWindowMigration } from "./202608170001-routine-recurrence-window";
import { userTenantMigration as userTenantInitialMigration } from "./202608180001-user-tenant";
import { passwordResetAndEmailChannelMigration } from "./202608190001-password-reset-and-email-channel";
import { userTenantMigration as userTenantFollowupMigration } from "./202608190002-user-tenant";
import { equipmentUsageAndCashActivationMigration } from "./202608190003-equipment-usage-and-cash-activation";
import { dropRedundantExerciseEquipmentMigration } from "./202608190004-drop-redundant-exercise-equipment";
import { uniqueGlobalExerciseNameMigration } from "./202608200001-unique-global-exercise-name";
import { scopeUniqueExerciseNameToCustomMigration } from "./202608200002-scope-unique-exercise-name-to-custom";
import { progressionMigration } from "./202608230001-progression";
import { userGenderMigration } from "./202608230002-user-gender";
import { authTokensMigration } from "./202608230003-auth-tokens";
import { userTermsConsentMigration } from "./202608250001-user-terms-consent";
import { progressionRestDaysMigration } from "./202608250002-progression-rest-days";
import { streakGeoVerificationMigration } from "./202608250003-streak-geo-verification";
import { userWeightIncrementMigration } from "./202608250004-user-weight-increment";
import { streakRewardFeaturesMigration } from "./202608250005-streak-reward-features";
import { profilePhotosMigration } from "./202608250006-profile-photos";
import { socialConnectionsMigration } from "./202608250007-social-connections";
import { chatMigration } from "./202608250008-chat";
import { userBranchMigration } from "./202608270001-user-branch";
import { userLastSeenMigration } from "./202608270002-user-last-seen";
import { branchCoverImageMigration } from "./202608270003-branch-cover-image";
import { branchAmenitiesGalleryMigration } from "./202608270004-branch-amenities-gallery";
import { branchBrandNameMigration } from "./202608270005-branch-brand-name";
import { chatSystemConversationsMigration } from "./202608270006-chat-system-conversations";
import { chatParticipantNicknameMigration } from "./202608270007-chat-participant-nickname";
import { chatReceiptsMigration } from "./202608270008-chat-receipts";
import { chatMessageMediaMigration } from "./202608270009-chat-message-media";
import { profileStoriesMigration } from "./202608280001-profile-stories";
import { profileViewsMigration } from "./202608280002-profile-views";
import { tenantsAndSystemAdminMigration } from "./202608290001-tenants-and-system-admin";
import { usuariosTenantNotNullMigration } from "./202608300001-usuarios-tenant-not-null";
import { facilitiesEquipmentMediaTenantMigration } from "./202608300002-facilities-equipment-media-tenant";
import { adminPermissionsMigration } from "./202609010001-admin-permissions";
import { socialDiscoveryPassesMigration } from "./202609020001-social-discovery-passes";
import { mediaStorageKeyIndexesMigration } from "./202609080001-media-storage-key-indexes";
import { socialInteractionsMigration } from "./202609110001-social-interactions";
import { dropOrphanAuthPasswordResetTokensMigration } from "./202609110002-drop-orphan-auth-password-reset-tokens";
import { deviceTokensMigration } from "./202609131200-device-tokens";
import { adminAuditLogMigration } from "./202609150001-admin-audit-log";
import { moderationMigration } from "./202609150002-moderation";
import { webPushDeviceTokensMigration } from "./202609160001-web-push-device-tokens";
import { profileBirthDateMigration } from "./202609160002-profile-birth-date";
import { exerciseMediaPlainHttpMigration } from "./202609160003-exercise-media-plain-http";
import { routineWorkoutFlowMigration } from "./202610060001-routine-workout-flow";
import { chatReadReceiptPreferencesMigration } from "./202610080001-chat-read-receipt-preferences";
import { routinesV2StructureMigration } from "./202610080001-routines-v2-structure";
import { routineSharingMigration } from "./202610080002-routine-sharing";
import { communityMigration } from "./202610080003-community";
import { moderationRoutineKindsMigration } from "./202610080004-moderation-routine-kinds";
import { programsMigration } from "./202610080005-programs";
import { cardioAndRewardsMigration } from "./202610080006-cardio-and-rewards";
import { socialProfileDiscoveryConsentMigration } from "./202610090001-social-profile-discovery-consent";
import { chatRevocationMigration } from "./202610090002-chat-revocation";
import { socialMapLocationsMigration } from "./202610090003-social-map-locations";
import { socialMapPlacesMigration } from "./202610090004-social-map-places";
import { socialMapPlaceBranchLinksMigration } from "./202610090005-social-map-place-branch-links";
import { socialBlocksMigration } from "./202610090006-social-blocks";
import { socialDiscoveryPreferencesMigration } from "./202610090007-social-discovery-preferences";
import { socialRecommendationVersionsMigration } from "./202610090008-social-recommendation-versions";
import { chatMessageIdempotencyMigration } from "./202610090009-chat-message-idempotency";
import { chatAudioMessageMigration } from "./202610090010-chat-audio-message";
import { chatStickerMessageMigration } from "./202610090011-chat-sticker-message";
import { chatMessageEditMigration } from "./202610090012-chat-message-edit";
import { chatMessageIdempotencyBodyMigration } from "./202610090013-chat-message-idempotency-body";
import { chatMessageLocalVisibilityMigration } from "./202610090014-chat-message-local-visibility";
import { chatMessageGlobalDeleteMigration } from "./202610090015-chat-message-global-delete";
import { routineGroupsCopiesSessionTargetsMigration } from "./202610100001-routine-groups-copies-session-targets";
import { storiesSelectedAudienceMigration } from "./202610100001-stories-selected-audience";
import { chatMessageStoryReferenceMigration } from "./202610100002-chat-message-story-reference";
import { chatStoryRequestFingerprintMigration } from "./202610100003-chat-story-request-fingerprint";
import { storyUploadIdempotencyMigration } from "./202610100004-story-upload-idempotency";
import { reelsMigration } from "./202610100005-reels";
import { reelUploadIdempotencyMigration } from "./202610110001-reel-upload-idempotency";
import { timedStrengthSetsMigration } from "./202610110001-timed-strength-sets";
import { trainingInvitationsMigration } from "./202610110002-training-invitations";
import { trainingInviteResponsesMigration } from "./202610110003-training-invite-responses";
import { trainingInviteCounterproposalsMigration } from "./202610110004-training-invite-counterproposals";
import { trainingInviteMeetingsChatEventsMigration } from "./202610110005-training-invite-meetings-chat-events";
import { trainingInviteExpirationMigration } from "./202610110006-training-invite-expiration";
import { trainingInviteDisconnectCancellationMigration } from "./202610110007-training-invite-disconnect-cancellation";
import { trainingInviteSharedSnapshotMigration } from "./202610110008-training-invite-shared-snapshot";
import { commentLikesMigration } from "./202610120001-comment-likes";
import { trainingInviteDeclineMigration } from "./202610120001-training-invite-decline";
import { reelSocialInteractionsMigration } from "./202610130001-reel-social-interactions";
import { sessionSkipsMigration } from "./202610130001-session-skips";
import { exerciseSearchMigration } from "./202610130002-exercise-search";
import { reelModerationMigration } from "./202610130002-reel-moderation";
import { badgesSocialCardioMigration } from "./202610130003-badges-social-cardio";
import { notificationSuppressionMigration } from "./202610130003-notification-suppression";
import { privateMessagePreviewsMigration } from "./202610130004-private-message-previews";
import { socialDiscoveryImpressionsMigration } from "./202610130005-social-discovery-impressions";
import { commentMediaMigration } from "./202610140001-comment-media";
import { chatEventCancellationMigration } from "./202610150001-chat-event-cancellation";
import { musicPlaylistsMigration } from "./202610150002-music-playlists";
import { premiosRetosEscudosMigration } from "./202610180001-premios-retos-escudos";
import { storyCaptionMigration } from "./202610180001-story-caption";
import { chatLocationLabelMigration } from "./202610180101-chat-location-label";
import { chatDisappearingMessagesMigration } from "./202610180102-chat-disappearing-messages";
import { chatRepliesReactionsForwardMigration } from "./202610180201-chat-replies-reactions-forward";
import { directoryAndAppstoreReviewsMigration } from "./202610190001-directory-and-appstore-reviews";
import { directoryMarketplaceAndPaymentsMigration } from "./202610190002-directory-marketplace-and-payments";
import { routineProgressExportAndAuditMigration } from "./202610190003-routine-progress-export-and-audit";
import { workoutExerciseSwapsMigration } from "./202610220001-workout-exercise-swaps";
import { branchLocationMigration } from "./202611080001-branch-location";
import { tutorialProgressInitialMigration } from "./202611080001-tutorial-progress";
import { tutorialProgressMigration } from "./202611120001-tutorial-progress";
import { messagePreviewsOnByDefaultMigration } from "./202611160001-message-previews-on-by-default";
import { progressionStrikesAndCoachCardsMigration } from "./202610190002-progression-strikes-and-coach-cards";
import { socialProfileDetailsMigration } from "./202611160101-social-profile-details";
import { userBirthDateAndLegalAcceptancesMigration } from "./202611160201-user-birth-date-and-legal-acceptances";
import { emailVerificationDevicesIdentitiesMigration } from "./202611170101-email-verification-devices-identities";
import { DatabaseMigration } from "./migration.types";
import { signupAntibotMigration } from "./202611170201-signup-antibot";
import { sessionsValidAfterMigration } from "./202611170301-sessions-valid-after";
import { notificationSecretMessagesMigration } from "./202611170401-notification-secret-messages";
import { privacyIpHmacAndConsentsMigration } from "./202611180201-privacy-ip-hmac-and-consents";
import { accountRightsMigration } from "./202611180101-account-rights";
import { downloadAuditIpContractAndClosedAccountSanctionsMigration } from "./202611180301-download-audit-ip-contract-and-closed-account-sanctions";
import { moderationLegalSafeguardsMigration } from "./202611180401-moderation-legal-safeguards";
import { authorDeletedEvidenceHoldMigration } from "./202611190101-author-deleted-evidence-hold";
import { discoveryRankingMigration } from "./202611190101-discovery-ranking";
import { exerciseMediaEvidenceHoldMigration } from "./202611190201-exercise-media-evidence-hold";
import { photoVerificationsMigration } from "./202611200101-photo-verifications";
import { platformModeratorsMigration } from "./202611200101-platform-moderators";
import { photoVerificationSelfieKeyIndexMigration } from "./202611200201-photo-verification-selfie-key-index";
import { revokeTenantAdminChatsMigration } from "./202611200301-revoke-tenant-admin-chats";
import { businessAccountsMigration } from "./202611200401-business-accounts";
import { businessNameSkeletonMigration } from "./202611200402-business-name-skeleton";
import { storedNameSkeletonMigration } from "./202611200403-stored-name-skeleton";
import { businessKycMigration } from "./202611200501-business-kyc";
import { businessListingsMigration } from "./202611200601-business-listings";
import { listingVersionStampMigration } from "./202611200602-listing-version-stamp";
import { businessConversationsMigration } from "./202611200701-business-conversations";
import { businessOrdersMigration } from "./202611200801-business-orders";
import { affiliationsMigration } from "./202611200901-affiliations";
import { affiliationsClosedRowsMigration } from "./202611200901-affiliations-closed-rows";
import { subscriptionLedgerMigration } from "./202611201001-subscription-ledger";
import { retireMembershipMachineryMigration } from "./202611201002-retire-membership-machinery";
import { gymMembershipVisibilityMigration } from "./202611201101-gym-membership-visibility";
import { businessClosureMigration } from "./202611201201-business-closure";
import { contractPaymentReceiptUrlMigration } from "./202611201202-contract-payment-receipt-url";
import { staffRolesToMembersMigration } from "./202611201301-staff-roles-to-members";
import { retireStaffAndAccessControlMigration } from "./202611201302-retire-staff-and-access-control";
import { retireTenantAdminChatsMigration } from "./202611201303-retire-tenant-admin-chats";
import { profileGoalSportPerformanceMigration } from "./202611210001-profile-goal-sport-performance";
import { validateProfileGoalCheckMigration } from "./202611210002-validate-profile-goal-check";
import { moderationReportsReporterIndexMigration } from "./202611210003-moderation-reports-reporter-index";
import { relabelFreeExerciseDbLicenseMigration } from "./202612300301-relabel-free-exercise-db-license";
import { exerciseVideoRefsMigration } from "./202612300401-exercise-video-refs";
import { storyThumbnailKeyMigration } from "./202612300501-story-thumbnail-key";
import { chatConversationActivityMigration } from "./202612300502-chat-conversation-activity";

/** Ordered migration registry. IDs must remain immutable after deployment. */
export const databaseMigrations: DatabaseMigration[] = [
  hardeningExerciseDataMigration,
  facilitiesMembershipMigration,
  accessNotificationsOutboxMigration,
  legacyImportStagingMigration,
  equipmentPlanCustomerDetailsMigration,
  notificationPreferencesMigration,
  domainEventsAndMembershipHistoryMigration,
  exerciseDatasetSyncStateMigration,
  customerExperienceMigration,
  trainingPlansRoutinesMigration,
  localExerciseMediaUrlMigration,
  exerciseMusclesAndRatingsMigration,
  routineRecurrenceWindowMigration,
  userTenantInitialMigration,
  passwordResetAndEmailChannelMigration,
  userTenantFollowupMigration,
  equipmentUsageAndCashActivationMigration,
  dropRedundantExerciseEquipmentMigration,
  uniqueGlobalExerciseNameMigration,
  scopeUniqueExerciseNameToCustomMigration,
  progressionMigration,
  userGenderMigration,
  authTokensMigration,
  userTermsConsentMigration,
  progressionRestDaysMigration,
  streakGeoVerificationMigration,
  userWeightIncrementMigration,
  streakRewardFeaturesMigration,
  profilePhotosMigration,
  socialConnectionsMigration,
  chatMigration,
  userBranchMigration,
  userLastSeenMigration,
  branchCoverImageMigration,
  branchAmenitiesGalleryMigration,
  branchBrandNameMigration,
  chatSystemConversationsMigration,
  chatParticipantNicknameMigration,
  chatReceiptsMigration,
  chatMessageMediaMigration,
  profileStoriesMigration,
  profileViewsMigration,
  tenantsAndSystemAdminMigration,
  usuariosTenantNotNullMigration,
  facilitiesEquipmentMediaTenantMigration,
  adminPermissionsMigration,
  socialDiscoveryPassesMigration,
  mediaStorageKeyIndexesMigration,
  socialInteractionsMigration,
  dropOrphanAuthPasswordResetTokensMigration,
  deviceTokensMigration,
  adminAuditLogMigration,
  moderationMigration,
  webPushDeviceTokensMigration,
  profileBirthDateMigration,
  exerciseMediaPlainHttpMigration,
  routineWorkoutFlowMigration,
  chatReadReceiptPreferencesMigration,
  routinesV2StructureMigration,
  routineSharingMigration,
  communityMigration,
  moderationRoutineKindsMigration,
  programsMigration,
  cardioAndRewardsMigration,
  socialProfileDiscoveryConsentMigration,
  chatRevocationMigration,
  socialMapLocationsMigration,
  socialMapPlacesMigration,
  socialMapPlaceBranchLinksMigration,
  socialBlocksMigration,
  socialDiscoveryPreferencesMigration,
  socialRecommendationVersionsMigration,
  chatMessageIdempotencyMigration,
  chatAudioMessageMigration,
  chatStickerMessageMigration,
  chatMessageEditMigration,
  chatMessageIdempotencyBodyMigration,
  chatMessageLocalVisibilityMigration,
  chatMessageGlobalDeleteMigration,
  routineGroupsCopiesSessionTargetsMigration,
  storiesSelectedAudienceMigration,
  chatMessageStoryReferenceMigration,
  chatStoryRequestFingerprintMigration,
  storyUploadIdempotencyMigration,
  reelsMigration,
  reelUploadIdempotencyMigration,
  timedStrengthSetsMigration,
  trainingInvitationsMigration,
  trainingInviteResponsesMigration,
  trainingInviteCounterproposalsMigration,
  trainingInviteMeetingsChatEventsMigration,
  trainingInviteExpirationMigration,
  trainingInviteDisconnectCancellationMigration,
  trainingInviteSharedSnapshotMigration,
  commentLikesMigration,
  trainingInviteDeclineMigration,
  reelSocialInteractionsMigration,
  sessionSkipsMigration,
  exerciseSearchMigration,
  reelModerationMigration,
  badgesSocialCardioMigration,
  notificationSuppressionMigration,
  privateMessagePreviewsMigration,
  socialDiscoveryImpressionsMigration,
  commentMediaMigration,
  chatEventCancellationMigration,
  musicPlaylistsMigration,
  premiosRetosEscudosMigration,
  storyCaptionMigration,
  chatLocationLabelMigration,
  chatDisappearingMessagesMigration,
  chatRepliesReactionsForwardMigration,
  directoryAndAppstoreReviewsMigration,
  directoryMarketplaceAndPaymentsMigration,
  routineProgressExportAndAuditMigration,
  progressionStrikesAndCoachCardsMigration,
  workoutExerciseSwapsMigration,
  branchLocationMigration,
  // #53 y #59 crean la misma tabla con IF NOT EXISTS: se conservan los dos ids
  // porque TEST pudo aplicar ya el primero.
  tutorialProgressInitialMigration,
  tutorialProgressMigration,
  messagePreviewsOnByDefaultMigration,
  socialProfileDetailsMigration,
  userBirthDateAndLegalAcceptancesMigration,
  emailVerificationDevicesIdentitiesMigration,
  signupAntibotMigration,
  sessionsValidAfterMigration,
  notificationSecretMessagesMigration,
  privacyIpHmacAndConsentsMigration,
  accountRightsMigration,
  downloadAuditIpContractAndClosedAccountSanctionsMigration,
  moderationLegalSafeguardsMigration,
  authorDeletedEvidenceHoldMigration,
  discoveryRankingMigration,
  exerciseMediaEvidenceHoldMigration,
  photoVerificationsMigration,
  platformModeratorsMigration,
  photoVerificationSelfieKeyIndexMigration,
  revokeTenantAdminChatsMigration,
  businessAccountsMigration,
  businessNameSkeletonMigration,
  storedNameSkeletonMigration,
  businessKycMigration,
  businessListingsMigration,
  listingVersionStampMigration,
  businessConversationsMigration,
  businessOrdersMigration,
  affiliationsMigration,
  affiliationsClosedRowsMigration,
  subscriptionLedgerMigration,
  retireMembershipMachineryMigration,
  gymMembershipVisibilityMigration,
  businessClosureMigration,
  contractPaymentReceiptUrlMigration,
  staffRolesToMembersMigration,
  retireStaffAndAccessControlMigration,
  retireTenantAdminChatsMigration,
  profileGoalSportPerformanceMigration,
  validateProfileGoalCheckMigration,
  moderationReportsReporterIndexMigration,
  onboardingRepiInputsMigration,
  exerciseTrainingTraitsMigration,
  relabelFreeExerciseDbLicenseMigration,
  exerciseVideoRefsMigration,
  storyThumbnailKeyMigration,
  chatConversationActivityMigration,
];
