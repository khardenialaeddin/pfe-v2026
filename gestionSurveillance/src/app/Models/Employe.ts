import { Compte } from './User';

export class Employe {
 id: number;
  nomComplet: string;
  matricule: string;
  poste: string;
  departement: string;
  localisation: string;
  phone: string;
  compte: Compte | null;
  statut: string ;


    constructor(id: number,
        nomComplet: string,
        matricule: string,
        poste: string,
        departement: string,
        localisation: string,
        phone: string,
        compte: Compte | null , statut: string) {
        this.id = id;
        this.nomComplet = nomComplet;
        this.matricule = matricule;
        this.poste = poste;
        this.departement = departement;
        this.localisation = localisation;
        this.phone = phone;
        this.compte = compte;
        this.statut = statut;
    }

    equals(other: Employe): boolean {
        if (!(other instanceof Employe)) {
            return false;
        }
        return this.id === other.id;
    }


}