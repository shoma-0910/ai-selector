import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Calendar, Store, User, Clock, CheckCircle, XCircle, Loader2, Phone, MapPin, AlertCircle, Building2, ChevronDown, ChevronRight, DollarSign, FileText } from "lucide-react";
import { format } from "date-fns";
import { ja } from "date-fns/locale";
import { useAuth } from "@/contexts/AuthContext";

interface ReservationRequest {
  id: string;
  organizationId: string;
  organizationName?: string;
  eventId: string;
  storeId: string;
  storeName: string;
  storeAddress: string;
  storePhone?: string;
  startDate: string;
  endDate: string;
  manager: string;
  status: "pending" | "approved" | "pending_confirmation" | "confirmed" | "rejected" | "completed";
  estimatedCost?: number;
  notes?: string;
  createdAt: string;
}

interface OrganizationGroup {
  organizationId: string;
  organizationName: string;
  requests: ReservationRequest[];
  pendingCount: number;
}

export default function ReservationRequests() {
  const { toast } = useToast();
  const { userInfo } = useAuth();
  const isReservationAgent = userInfo?.role === "reservation_agent";
  const [selectedRequest, setSelectedRequest] = useState<ReservationRequest | null>(null);
  const [actionDialogOpen, setActionDialogOpen] = useState(false);
  const [actionType, setActionType] = useState<"approve" | "reject" | null>(null);
  const [actionNotes, setActionNotes] = useState("");
  const [actionEstimatedCost, setActionEstimatedCost] = useState("");
  const [expandedOrgs, setExpandedOrgs] = useState<Set<string>>(new Set());

  const { data: requests = [], isLoading } = useQuery<ReservationRequest[]>({
    queryKey: ["/api/reservation-requests"],
  });

  const updateRequestMutation = useMutation({
    mutationFn: async ({ id, status, notes, estimatedCost }: { id: string; status: string; notes?: string; estimatedCost?: number }) => {
      const res = await apiRequest("PATCH", `/api/reservation-requests/${id}`, { status, notes, estimatedCost });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reservation-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      setActionDialogOpen(false);
      setSelectedRequest(null);
      setActionNotes("");
      setActionEstimatedCost("");
      toast({
        title: "更新完了",
        description: actionType === "approve" ? "予約を承認しました。組織に通知されました。" : "予約を拒否しました",
      });
    },
    onError: (error: any) => {
      toast({
        title: "エラー",
        description: error.message || "更新に失敗しました",
        variant: "destructive",
      });
    },
  });

  const requestConfirmationMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/reservation-requests/${id}/request-confirmation`, {});
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reservation-requests"] });
      toast({
        title: "確定申込完了",
        description: "予約代行に確定申込を送信しました。最終確認をお待ちください。",
      });
    },
    onError: (error: any) => {
      toast({
        title: "エラー",
        description: error.message || "確定申込に失敗しました",
        variant: "destructive",
      });
    },
  });

  const finalConfirmMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/reservation-requests/${id}/final-confirm`, {});
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reservation-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      toast({
        title: "最終確定完了",
        description: "予約を最終確定しました。イベントが作成されました。",
      });
    },
    onError: (error: any) => {
      toast({
        title: "エラー",
        description: error.message || "最終確定に失敗しました",
        variant: "destructive",
      });
    },
  });

  const handleAction = (request: ReservationRequest, type: "approve" | "reject") => {
    setSelectedRequest(request);
    setActionType(type);
    setActionEstimatedCost("");
    setActionDialogOpen(true);
  };

  const submitAction = () => {
    if (!selectedRequest || !actionType) return;
    
    let estimatedCost: number | undefined = undefined;
    if (actionType === "approve" && actionEstimatedCost.trim() !== "") {
      const parsedCost = parseInt(actionEstimatedCost, 10);
      if (!Number.isFinite(parsedCost) || parsedCost < 0) {
        toast({
          title: "入力エラー",
          description: "金額は0以上の数値で入力してください",
          variant: "destructive",
        });
        return;
      }
      estimatedCost = parsedCost;
    }

    updateRequestMutation.mutate({
      id: selectedRequest.id,
      status: actionType === "approve" ? "approved" : "rejected",
      notes: actionNotes,
      ...(estimatedCost !== undefined ? { estimatedCost } : {}),
    });
  };

  const toggleOrganization = (orgId: string) => {
    setExpandedOrgs(prev => {
      const newSet = new Set(prev);
      if (newSet.has(orgId)) {
        newSet.delete(orgId);
      } else {
        newSet.add(orgId);
      }
      return newSet;
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
            {isReservationAgent ? "要請中" : "未処理"}
          </Badge>
        );
      case "approved":
        return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">要請確認</Badge>;
      case "pending_confirmation":
        return <Badge variant="outline" className="bg-cyan-50 text-cyan-700 border-cyan-200">確定申込中</Badge>;
      case "confirmed":
        return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">確定済み</Badge>;
      case "rejected":
        return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">拒否</Badge>;
      case "completed":
        return <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">完了</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const groupByOrganization = (requests: ReservationRequest[]): OrganizationGroup[] => {
    const groups: Record<string, OrganizationGroup> = {};
    
    requests.forEach(request => {
      const orgId = request.organizationId;
      if (!groups[orgId]) {
        groups[orgId] = {
          organizationId: orgId,
          organizationName: request.organizationName || "不明な組織",
          requests: [],
          pendingCount: 0,
        };
      }
      groups[orgId].requests.push(request);
      if (request.status === "pending") {
        groups[orgId].pendingCount++;
      }
    });
    
    return Object.values(groups).sort((a, b) => b.pendingCount - a.pendingCount);
  };

  const organizationGroups = groupByOrganization(requests);
  const totalPending = requests.filter(r => r.status === "pending").length;

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <div className="space-y-2">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-5 w-96" />
        </div>
        <div className="grid gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">予約要請</h1>
        <p className="text-muted-foreground">
          各組織からの店舗予約依頼を確認し、処理してください
        </p>
        {totalPending > 0 && (
          <Badge variant="destructive" className="mt-2">
            未処理: {totalPending}件
          </Badge>
        )}
      </div>

      {organizationGroups.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <AlertCircle className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-lg font-medium">予約要請はありません</p>
            <p className="text-sm text-muted-foreground mt-1">新しい予約要請が届くとここに表示されます</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {organizationGroups.map((group) => (
            <Card key={group.organizationId} data-testid={`org-group-${group.organizationId}`}>
              <Collapsible
                open={expandedOrgs.has(group.organizationId)}
                onOpenChange={() => toggleOrganization(group.organizationId)}
              >
                <CollapsibleTrigger asChild>
                  <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {expandedOrgs.has(group.organizationId) ? (
                          <ChevronDown className="w-5 h-5 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="w-5 h-5 text-muted-foreground" />
                        )}
                        <Building2 className="w-5 h-5 text-primary" />
                        <CardTitle className="text-lg">{group.organizationName}</CardTitle>
                      </div>
                      <div className="flex items-center gap-2">
                        {group.pendingCount > 0 && (
                          <Badge variant="destructive">
                            <Clock className="w-3 h-3 mr-1" />
                            未処理: {group.pendingCount}件
                          </Badge>
                        )}
                        <Badge variant="secondary">
                          全{group.requests.length}件
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <CardContent className="space-y-4 pt-0">
                    {group.requests.map((request) => (
                      <div
                        key={request.id}
                        className={`p-4 border rounded-lg ${
                          request.status === "pending" 
                            ? "border-l-4 border-l-yellow-500 bg-yellow-50/30" 
                            : "bg-muted/30 opacity-75"
                        }`}
                        data-testid={`request-card-${request.id}`}
                      >
                        <div className="flex items-start justify-between flex-wrap gap-2 mb-3">
                          <div>
                            <h4 className="font-semibold flex items-center gap-2">
                              <Store className="w-4 h-4" />
                              {request.storeName}
                            </h4>
                            <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                              <MapPin className="w-3 h-3" />
                              {request.storeAddress}
                            </p>
                          </div>
                          {getStatusBadge(request.status)}
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm mb-3">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-muted-foreground" />
                            <span>
                              {format(new Date(request.startDate), "yyyy/MM/dd (E)", { locale: ja })} - {format(new Date(request.endDate), "MM/dd (E)", { locale: ja })}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <User className="w-4 h-4 text-muted-foreground" />
                            <span>担当: {request.manager}</span>
                          </div>
                          {request.storePhone && (
                            <div className="flex items-center gap-2">
                              <Phone className="w-4 h-4 text-muted-foreground" />
                              <span>{request.storePhone}</span>
                            </div>
                          )}
                        </div>
                        
                        {request.status === "approved" && request.estimatedCost !== undefined && request.estimatedCost !== null && (
                          <div className="flex items-center gap-2 mb-3 p-2 bg-green-50 dark:bg-green-950/20 rounded border border-green-200 dark:border-green-800">
                            <DollarSign className="w-4 h-4 text-green-700 dark:text-green-400" />
                            <span className="text-sm font-semibold text-green-700 dark:text-green-400">
                              金額: ¥{request.estimatedCost.toLocaleString()}
                            </span>
                          </div>
                        )}
                        
                        {request.status === "approved" && request.notes && (
                          <div className="mb-3 p-2 bg-green-50 dark:bg-green-950/20 rounded border border-green-200 dark:border-green-800">
                            <div className="flex items-start gap-2">
                              <FileText className="w-4 h-4 text-green-700 dark:text-green-400 mt-0.5 flex-shrink-0" />
                              <div>
                                <p className="text-xs font-medium text-green-700 dark:text-green-400 mb-1">承認時の備考</p>
                                <p className="text-sm text-green-800 dark:text-green-300 whitespace-pre-wrap">{request.notes}</p>
                              </div>
                            </div>
                          </div>
                        )}
                        
                        {request.status === "rejected" && request.notes && (
                          <div className="mb-3 p-2 bg-red-50 dark:bg-red-950/20 rounded border border-red-200 dark:border-red-800">
                            <div className="flex items-start gap-2">
                              <FileText className="w-4 h-4 text-red-700 dark:text-red-400 mt-0.5 flex-shrink-0" />
                              <div>
                                <p className="text-xs font-medium text-red-700 dark:text-red-400 mb-1">却下理由</p>
                                <p className="text-sm text-red-800 dark:text-red-300 whitespace-pre-wrap">{request.notes}</p>
                              </div>
                            </div>
                          </div>
                        )}
                        
                        {request.status === "pending" && request.notes && (
                          <p className="text-sm text-muted-foreground bg-muted p-2 rounded mb-3">{request.notes}</p>
                        )}
                        
                        {request.status === "pending" && isReservationAgent && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => handleAction(request, "approve")}
                              data-testid={`button-approve-${request.id}`}
                            >
                              <CheckCircle className="w-4 h-4 mr-1" />
                              承認
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleAction(request, "reject")}
                              data-testid={`button-reject-${request.id}`}
                            >
                              <XCircle className="w-4 h-4 mr-1" />
                              拒否
                            </Button>
                          </div>
                        )}
                        
                        {request.status === "approved" && !isReservationAgent && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => requestConfirmationMutation.mutate(request.id)}
                              disabled={requestConfirmationMutation.isPending}
                              data-testid={`button-request-confirmation-${request.id}`}
                            >
                              {requestConfirmationMutation.isPending ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              ) : (
                                <CheckCircle className="w-4 h-4 mr-1" />
                              )}
                              確定申込
                            </Button>
                          </div>
                        )}

                        {request.status === "pending_confirmation" && isReservationAgent && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => finalConfirmMutation.mutate(request.id)}
                              disabled={finalConfirmMutation.isPending}
                              data-testid={`button-final-confirm-${request.id}`}
                            >
                              {finalConfirmMutation.isPending ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              ) : (
                                <CheckCircle className="w-4 h-4 mr-1" />
                              )}
                              最終確定
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </CardContent>
                </CollapsibleContent>
              </Collapsible>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={actionDialogOpen} onOpenChange={setActionDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionType === "approve" ? "予約を承認" : "予約を拒否"}
            </DialogTitle>
            <DialogDescription>
              {selectedRequest?.storeName} への予約を{actionType === "approve" ? "承認" : "拒否"}しますか？
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {actionType === "approve" && (
              <div className="space-y-2">
                <Label htmlFor="action-estimated-cost">金額（円）<span className="text-muted-foreground text-xs ml-1">（任意）</span></Label>
                <Input
                  id="action-estimated-cost"
                  type="number"
                  inputMode="numeric"
                  value={actionEstimatedCost}
                  onChange={(e) => setActionEstimatedCost(e.target.value)}
                  placeholder="例: 300000"
                  data-testid="input-action-estimated-cost"
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="action-notes">{actionType === "approve" ? "備考（任意）" : "理由（任意）"}</Label>
              <Textarea
                id="action-notes"
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
                placeholder={actionType === "approve" ? "会社への連絡事項を入力..." : "拒否理由を入力..."}
                data-testid="textarea-action-notes"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialogOpen(false)}>
              キャンセル
            </Button>
            <Button
              onClick={submitAction}
              disabled={updateRequestMutation.isPending}
              variant={actionType === "approve" ? "default" : "destructive"}
              data-testid="button-confirm-action"
            >
              {updateRequestMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {actionType === "approve" ? "承認する" : "拒否する"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
