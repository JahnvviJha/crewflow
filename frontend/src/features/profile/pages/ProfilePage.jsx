import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useDispatch, useSelector } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Building2,
  CalendarDays,
  Camera,
  Mail,
  ShieldCheck,
  Upload,
} from "lucide-react";
import Avatar from "../../../components/ui/Avatar";
import Badge from "../../../components/ui/Badge";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Textarea from "../../../components/ui/Textarea";
import { setAuthenticatedUser } from "../../auth/state/authSlice";
import { useDepartmentDetails } from "../../departments/hooks/useDepartments";
import {
  updateOwnProfile,
  uploadOwnAvatar,
} from "../../employees/api/employeeApi";
import { useToast } from "../../../hooks/useToast";
import {
  ALLOWED_AVATAR_TYPES,
  MAX_AVATAR_BYTES,
} from "../../../utils/constants";
import { formatDateUTC, getErrorMessage } from "../../../utils/formatters";

export default function ProfilePage() {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const user = useSelector((state) => state.auth.user);
  const isDemo = Boolean(user?.isDemo);

  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const [profileError, setProfileError] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const deptId = user?.department?._id || null;
  const deptQuery = useDepartmentDetails(deptId);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    defaultValues: {
      name: user?.name || "",
      bio: user?.bio || "",
    },
  });

  useEffect(() => {
    reset({
      name: user?.name || "",
      bio: user?.bio || "",
    });
  }, [user?.name, user?.bio, reset]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (event) => {
    setUploadError("");
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setUploadError("Only JPEG, PNG, and WebP images are supported.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setUploadError("Image must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearSelectedFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl("");
    setUploadProgress(0);
    setUploadError("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleUploadAvatar = async () => {
    if (!selectedFile) return;
    setUploadError("");
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const updated = await uploadOwnAvatar(selectedFile, (progressEvent) => {
        if (progressEvent.total) {
          setUploadProgress(
            Math.round((progressEvent.loaded / progressEvent.total) * 100)
          );
        }
      });
      dispatch(setAuthenticatedUser(updated));
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      clearSelectedFile();
      showToast("success", "Avatar updated");
    } catch (error) {
      setUploadError(getErrorMessage(error, "Unable to upload avatar"));
    } finally {
      setIsUploading(false);
    }
  };

  const onSaveProfile = async (values) => {
    setProfileError("");
    setIsSavingProfile(true);
    try {
      const updated = await updateOwnProfile({
        name: values.name.trim(),
        bio: values.bio.trim(),
      });
      dispatch(setAuthenticatedUser(updated));
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      queryClient.invalidateQueries({ queryKey: ["departments"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      showToast("success", "Profile updated");
    } catch (error) {
      setProfileError(getErrorMessage(error));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const deptManager = deptQuery.data?.manager;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[var(--cf-text)]">
          Profile
        </h2>
        <p className="mt-0.5 text-sm text-[var(--cf-text-muted)]">
          Manage your display name, bio, avatar, and review your department details.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* Editable Profile & Avatar */}
        <div className="space-y-6">
          <section className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 shadow-[var(--cf-shadow-sm)]">
            <h3 className="text-sm font-semibold text-[var(--cf-text)]">
              Profile photo
            </h3>
            <p className="mt-0.5 text-xs text-[var(--cf-text-muted)]">
              JPEG, PNG, or WebP up to 2 MB. Initials are shown when no image is set.
            </p>

            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar
                name={user?.name}
                src={previewUrl || user?.avatar}
                size="lg"
                className="!h-16 !w-16 !text-lg"
              />

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={isDemo}
                  onChange={handleFileChange}
                  className="sr-only"
                  id="avatar-file-input"
                />
                <label
                  htmlFor="avatar-file-input"
                  aria-disabled={isDemo || undefined}
                  title={isDemo ? "Disabled in read-only demo mode" : undefined}
                  className={`inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 text-xs font-medium text-[var(--cf-text)] ${
                    isDemo
                      ? "cursor-not-allowed opacity-50"
                      : "cursor-pointer hover:bg-[var(--cf-surface-muted)]"
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Choose image
                </label>
                {isDemo && (
                  <span className="text-xs text-[var(--cf-text-muted)]">
                    Disabled in read-only demo mode.
                  </span>
                )}

                {selectedFile && (
                  <>
                    <Button
                      size="sm"
                      isLoading={isUploading}
                      onClick={handleUploadAvatar}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {isUploading ? `Uploading ${uploadProgress}%` : "Upload"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isUploading}
                      onClick={clearSelectedFile}
                    >
                      Cancel
                    </Button>
                  </>
                )}
              </div>
            </div>

            {uploadError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--cf-danger)]/30 bg-[var(--cf-danger-soft)] px-3 py-2.5 text-xs text-[var(--cf-danger)]"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 shadow-[var(--cf-shadow-sm)]">
            <h3 className="text-sm font-semibold text-[var(--cf-text)]">
              Personal details
            </h3>
            <p className="mt-0.5 text-xs text-[var(--cf-text-muted)]">
              Role, email, department, and status are managed by workspace administrators.
            </p>

            {profileError && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-[var(--cf-danger)]/30 bg-[var(--cf-danger-soft)] px-3 py-2.5 text-sm text-[var(--cf-danger)]"
              >
                {profileError}
              </p>
            )}

            <form
              onSubmit={handleSubmit(onSaveProfile)}
              noValidate
              className="mt-4 space-y-4"
            >
              <Input
                label="Full name"
                required
                disabled={isDemo}
                error={errors.name?.message}
                {...register("name", {
                  required: "Name is required",
                  minLength: { value: 2, message: "At least 2 characters" },
                  maxLength: { value: 80, message: "At most 80 characters" },
                })}
              />

              <Textarea
                label="Bio"
                rows={3}
                disabled={isDemo}
                placeholder="Share a short note about your role or focus areas..."
                error={errors.bio?.message}
                {...register("bio", {
                  maxLength: { value: 400, message: "At most 400 characters" },
                })}
              />

              <div className="flex items-center justify-between gap-3">
                {isDemo ? (
                  <span className="text-xs text-[var(--cf-text-muted)]">
                    Profile editing is disabled in read-only demo mode.
                  </span>
                ) : (
                  <span />
                )}
                <Button
                  type="submit"
                  isLoading={isSavingProfile}
                  disabled={isDemo || !isDirty}
                  title={isDemo ? "Disabled in read-only demo mode" : undefined}
                >
                  Save profile
                </Button>
              </div>
            </form>
          </section>
        </div>

        {/* Read-only Account & Department Card */}
        <aside className="space-y-6">
          <section className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 shadow-[var(--cf-shadow-sm)]">
            <h3 className="text-sm font-semibold text-[var(--cf-text)]">
              Workspace information
            </h3>

            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[var(--cf-text-muted)]" />
                <div className="min-w-0">
                  <dt className="text-xs text-[var(--cf-text-muted)]">Work email</dt>
                  <dd className="truncate font-medium text-[var(--cf-text)]">
                    {user?.email}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--cf-text-muted)]" />
                <div>
                  <dt className="text-xs text-[var(--cf-text-muted)]">Role &amp; status</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    <Badge tone="primary" className="capitalize">
                      {user?.role}
                    </Badge>
                    <Badge
                      tone={user?.status === "active" ? "success" : "neutral"}
                      className="capitalize"
                    >
                      {user?.status}
                    </Badge>
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[var(--cf-text-muted)]" />
                <div>
                  <dt className="text-xs text-[var(--cf-text-muted)]">Joined</dt>
                  <dd className="font-medium text-[var(--cf-text)]">
                    {formatDateUTC(user?.joiningDate)}
                  </dd>
                </div>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 shadow-[var(--cf-shadow-sm)]">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[var(--cf-primary-text)]" />
              <h3 className="text-sm font-semibold text-[var(--cf-text)]">
                Department
              </h3>
            </div>

            {!user?.department ? (
              <p className="mt-3 text-sm text-[var(--cf-text-muted)]">
                You are not currently assigned to a department.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--cf-text)]">
                    {user.department.name}
                  </p>
                  {user.department.description && (
                    <p className="mt-0.5 text-xs text-[var(--cf-text-muted)]">
                      {user.department.description}
                    </p>
                  )}
                </div>

                {deptQuery.data && (
                  <p className="text-xs text-[var(--cf-text-secondary)]">
                    {deptQuery.data.activeMemberCount} active team member(s)
                  </p>
                )}

                <div className="border-t border-[var(--cf-border)] pt-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--cf-text-muted)]">
                    Manager
                  </p>
                  {deptManager ? (
                    <div className="mt-2 flex items-center gap-2.5">
                      <Avatar
                        name={deptManager.name}
                        src={deptManager.avatar}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--cf-text)]">
                          {deptManager.name}
                        </p>
                        {deptManager.jobTitle && (
                          <p className="truncate text-[11px] text-[var(--cf-text-muted)]">
                            {deptManager.jobTitle}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-[var(--cf-text-muted)]">
                      No manager assigned
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
